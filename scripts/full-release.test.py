"""Exercise the real archive parser and coordinated publication using isolated data."""
import contextlib
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import sqlite3
import sys
import tarfile
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('full_release_tested', ROOT/'deploy/operations/release.py')
release = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = release
spec.loader.exec_module(release)
OLD, NEW = 'a'*40, 'b'*40


def add(bundle, name, data=b'x', link=None, kind=None):
    member = tarfile.TarInfo(name)
    if kind is not None:
        member.type, member.linkname = kind, link or ''
    elif link is not None:
        member.type, member.linkname = tarfile.SYMTYPE, link
    else:
        member.size = len(data)
    bundle.addfile(member, io.BytesIO(data) if member.isfile() else None)


def static_bytes(commit=NEW):
    data = {'index.html':b'01PLAYER', 'CNAME':b'club.01aiedu.com', 'lingyi-logo.jpg':b'logo',
            'assets/app.js':b'console.log(1)', 'assets/app.css':b'body{}',
            'version.json':json.dumps({'commit':commit,'builtAt':'2026-12-01T06:00:00Z'}).encode()}
    data['SHA256SUMS']=''.join(hashlib.sha256(value).hexdigest()+'  '+key+'\n' for key,value in data.items()).encode()
    output=io.BytesIO()
    with tarfile.open(fileobj=output,mode='w:gz') as bundle:
        for name,value in data.items():add(bundle,name,value)
    return output.getvalue()


def application(path, commit=NEW, extras=()):
    with tarfile.open(path,'w:gz') as bundle:
        files={'package.json':b'{}','server/start.mjs':b'// prebuilt server',
               'cms/.nvmrc':b'24.22.3','cms/package.json':b'{}','cms/.next/BUILD_ID':b'fixture',
               'cms/node_modules/next/dist/bin/next':b'// prebuilt next',
               'cms/node_modules/payload/bin.js':b'// migration CLI','static-release.tgz':static_bytes(commit)}
        for name,value in files.items():add(bundle,name,value)
        add(bundle,'public',link='dist')
        add(bundle,'cms/.next/cache',link='/var/cache/01player-cms')
        for item in extras:add(bundle,**item)


def database(root):
    for name in ['cms','community']:(root/name).mkdir(parents=True)
    state={'instanceId':'fixture-instance','registrationStore':'sqlite-v1','registrations':None,
           'registrationSecret':'fixture-receipt-secret','users':[{'id':'user-1'}],
           'events':[],'projects':[],'recruitments':[]}
    (root/'community/community.json').write_text(json.dumps(state))
    with sqlite3.connect(root/'community/community.json.registrations.sqlite') as db:
        db.execute('create table registration_store(instance text,format text)')
        db.execute('insert into registration_store values(?,?)',('fixture-instance','sqlite-v1'))
        db.execute('create table registrations(id text,body text)')
        db.execute('insert into registrations values(?,?)',('receipt-1',json.dumps({'id':'receipt-1'})))
    with sqlite3.connect(root/'cms/cms.sqlite') as db:
        db.execute('create table staff(id integer primary key,name text)')
        db.execute('insert into staff values(1,"Fixture")')
    (root/'cms/manifest.json').write_text('{"sections":{}}')


class ArchiveTests(unittest.TestCase):
    def test_wire_digest_and_size(self):
        with tempfile.TemporaryDirectory() as directory:
            target=Path(directory)/'wire'
            with self.assertRaises(ValueError):release.archive_tool.receive(io.BytesIO(b'bad'),target,'0'*64)
            target.unlink()
            with patch.object(release.archive_tool,'MAX_COMPRESSED',2):
                with self.assertRaises(ValueError):release.archive_tool.receive(io.BytesIO(b'123'),target,'0'*64)

    def test_real_complete_package(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory);archive=root/'release.tgz';stage=root/'candidate';stage.mkdir()
            application(archive)
            release.verify_candidate(archive,stage,NEW)
            self.assertEqual(json.loads((stage/'dist/version.json').read_text())['commit'],NEW)
            self.assertTrue((stage/'public').is_symlink())

    def test_paths_links_and_duplicates_cannot_escape(self):
        cases=[{'name':'../outside'}, {'name':'/etc/escape'},
               {'name':'cms/escape','link':'../../../outside'},
               {'name':'cms/link','link':'/etc'}, {'name':'cms/hard','kind':tarfile.LNKTYPE},
               {'name':'package.json'}, {'name':'.env'},
               {'name':'cms/link/file'}, {'name':'cms/.next/cache/file'}]
        for item in cases:
            with self.subTest(item=item),tempfile.TemporaryDirectory() as directory:
                root=Path(directory);archive=root/'release.tgz';stage=root/'candidate';stage.mkdir()
                extras=[item]
                if item['name']=='cms/link/file':extras=[{'name':'cms/link','link':'node_modules'},item]
                application(archive,extras=extras)
                with self.assertRaises((ValueError,OSError)):release.archive_tool.extract(archive,stage)
                self.assertFalse((root/'outside').exists())

    def test_mismatched_static_revision_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory);archive=root/'release.tgz';stage=root/'candidate';stage.mkdir()
            application(archive,OLD)
            with self.assertRaises(ValueError):release.verify_candidate(archive,stage,NEW)

    def test_package_internal_hardlinks_become_regular_files(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory);archive=root/'release.tgz';stage=root/'candidate';stage.mkdir()
            application(archive,extras=[{'name':'cms/copy.json','kind':tarfile.LNKTYPE,'link':'cms/package.json'}])
            release.verify_candidate(archive,stage,NEW)
            self.assertEqual((stage/'cms/copy.json').read_bytes(),b'{}')
            self.assertFalse((stage/'cms/copy.json').is_symlink())

    def test_only_the_exact_forced_command_is_accepted(self):
        self.assertEqual(release.parse_command('publish-full '+NEW+' '+'c'*64),(NEW,'c'*64))
        for value in ['publish','bash','publish-full '+NEW+' '+'c'*64+';id','publish-full '+NEW+'\n'+'c'*64]:
            with self.assertRaises(ValueError):release.parse_command(value)

    def test_github_requires_current_main_and_all_checks(self):
        run={'id':1,'path':'.github/workflows/ci.yml','head_branch':'main'}
        jobs=[{'name':name,'conclusion':'success'} for name in ['Build and verify website',
              'Verify operations, publishing and registration integration','package / Build Linux runtime outside production']]
        with patch.object(release,'github',side_effect=[{'object':{'sha':NEW}},{'workflow_runs':[run]},{'jobs':jobs}]):
            release.authorize(NEW)
        with patch.object(release,'github',return_value={'object':{'sha':OLD}}):
            with self.assertRaises(release.Superseded):release.authorize(NEW)
        with patch.object(release,'github',side_effect=[{'object':{'sha':NEW}},{'workflow_runs':[run]},{'jobs':jobs[:2]}]):
            with self.assertRaises(ValueError):release.authorize(NEW)


class PublicationTests(unittest.TestCase):
    def fixture(self,directory,failure=None):
        root=Path(directory)
        paths=release.Paths(runtime=root/'runtime',data=root/'data',backups=root/'backups',
                            control=root/'control',gate=root/'control/maintenance',static=root/'static')
        for path in [paths.runtime/'releases',paths.static/'releases',paths.backups,paths.control]:path.mkdir(parents=True)
        old_runtime=paths.runtime/'releases/legacy';(old_runtime/'dist').mkdir(parents=True)
        (old_runtime/'dist/version.json').write_text(json.dumps({'commit':OLD}))
        old_static=paths.static/'releases/old';old_static.mkdir();(old_static/'version.json').write_text(json.dumps({'commit':OLD}))
        release.point(paths.runtime/'current',old_runtime);release.point(paths.static/'current',old_static)
        database(paths.data)
        archive=root/'release.tgz';application(archive)
        digest=release.archive_tool.sha256(archive)
        events=[]
        def runner(args,**kwargs):
            events.append(tuple(map(str,args)))
            self.assertTrue(paths.gate.exists())
            if args[:3]==['systemctl','start','01player-cms-migrate'] and failure=='migration':
                state=json.loads((paths.data/'community/community.json').read_text());state['registrationSecret']='bad'
                (paths.data/'community/community.json').write_text(json.dumps(state))
                raise RuntimeError('migration failed')
            if str(args[0])=='runuser':
                if '--rollback' in args:release.point(paths.static/'current',old_static)
                else:
                    new_static=paths.static/'releases/new';new_static.mkdir()
                    with contextlib.redirect_stdout(io.StringIO()):release.static_verify.verify(args[-1],new_static)
                    release.point(paths.static/'current',new_static)
                    if failure=='static':raise RuntimeError('static failed')
        def checker(commit,require_revision=True):
            events.append(('health',commit))
            if failure=='health' and commit==NEW:raise RuntimeError('health failed')
            self.assertEqual(json.loads((paths.static/'current/version.json').read_text())['commit'],commit)
            self.assertEqual(json.loads((paths.runtime/'current/dist/version.json').read_text())['commit'],commit)
        publisher=release.Publisher(paths,runner,lambda commit:None,checker)
        return paths,publisher,archive,digest,events

    def test_success_keeps_gate_until_both_versions_are_ready_and_is_idempotent(self):
        with tempfile.TemporaryDirectory() as directory:
            paths,publisher,archive,digest,events=self.fixture(directory)
            publisher.publish(archive,NEW,digest)
            self.assertFalse(paths.gate.exists())
            self.assertEqual((paths.runtime/'previous').resolve().name,'legacy')
            self.assertEqual(len(list((paths.control/'successful').iterdir())),1)
            stops=sum(event[:2]==('systemctl','stop') for event in events)
            publisher.publish(archive,NEW,digest)
            self.assertEqual(sum(event[:2]==('systemctl','stop') for event in events),stops)

    def test_migration_static_and_health_failure_restore_code_and_paired_data(self):
        for failure in ['migration','static','health']:
            with self.subTest(failure=failure),tempfile.TemporaryDirectory() as directory:
                paths,publisher,archive,digest,_=self.fixture(directory,failure)
                user=SimpleNamespace(pw_uid=os.getuid(),pw_gid=os.getgid())
                with patch.object(release.pwd,'getpwnam',return_value=user):
                    with self.assertRaises(RuntimeError):publisher.publish(archive,NEW,digest)
                self.assertEqual((paths.runtime/'current').resolve().name,'legacy')
                self.assertEqual((paths.static/'current').resolve().name,'old')
                state=json.loads((paths.data/'community/community.json').read_text())
                self.assertEqual(state['registrationSecret'],'fixture-receipt-secret')
                self.assertEqual([row['id'] for row in state['registrations']],['receipt-1'])
                self.assertFalse(paths.gate.exists())
                self.assertTrue(list(paths.backups.glob('failed-data-*')))

    def test_failed_recovery_keeps_public_access_closed(self):
        with tempfile.TemporaryDirectory() as directory:
            paths,publisher,archive,digest,_=self.fixture(directory,'health')
            publisher.static_rollback=lambda previous: (_ for _ in ()).throw(RuntimeError('recovery blocked'))
            with self.assertRaises(RuntimeError):publisher.publish(archive,NEW,digest)
            self.assertTrue(paths.gate.exists())


if __name__=='__main__':
    unittest.main()
