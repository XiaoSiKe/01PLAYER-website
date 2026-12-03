'use client';

import { useDeskLanguage } from './DeskLanguage';
import { FiArrowRight } from 'react-icons/fi';
import dynamic from 'next/dynamic';
import { Button, Field } from '../../../src/community/CommunityUi';
import { AccountAccess } from '../../../src/community/account/AccountAccess';
import { AccountForm, PasswordField } from '../../../src/community/account/AccountForm';
import { operationsName } from '../branding.mjs';
import { communityApi } from '../../../src/community/api';
import { announceSessionChange } from '../../../src/community/account/navigation';
import { readDeskJson } from './desk';
import { ThemeToggle } from '../../../src/Theme';

const SiteBackground = dynamic(() => import('../../../src/components/SiteBackground'), { ssr: false });
const SiteNavigation = dynamic(() => import('../../../src/components/SiteNavigation'), { ssr: false });

export default function StaffLoginForm({ loginUrl, helpUrl, redirectTo }) {
  const { t } = useDeskLanguage();
  async function authenticate({ account, password }) {
    const loginName = account.trim();
    try {
      const websiteSession = await communityApi('login', { loginName, password }).catch(error => {
        // Once website credentials are accepted, the current website level controls access.
        if ([400, 401].includes(error.status) && loginName.includes('@')) return null;
        throw error;
      });
      if (websiteSession) {
        announceSessionChange();
        await readDeskJson('/cms-api/community-sign-in', { method: 'POST', headers: { 'x-01-desk': '1' } });
      } else {
        const response = await fetch(loginUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: loginName, password }),
        });
        const data = await response.json().catch(() => null);
        if (!response.ok || !data?.user?.id) {
          throw new Error(response.status === 401 ? '账号或密码不正确。'
            : data?.errors?.[0]?.message || '登录未完成，请重试。');
        }
      }
    } catch (error) {
      throw new Error(t(error.message));
    }
    window.location.replace(redirectTo);
  }

  return (
    <>
      <SiteBackground />
      <SiteNavigation standalone mobileDetail={false} headerActions={<ThemeToggle translate={t} />} />
      <div className="community-shell">
        <main>
          <AccountAccess title={t(operationsName)}>
            <AccountForm onSubmit={authenticate} submit={t("登录")} pending={t("正在登录…")}>
              <Field label={t('账号或邮箱')} name="account" type="text" autoComplete="username"
                autoCapitalize="none" spellCheck={false} required />
              <PasswordField name="password" label={t("密码")} maxLength={null} />
            </AccountForm>
            <Button href={helpUrl} className="account-switch">{t("忘记密码？")}<FiArrowRight aria-hidden="true" />
            </Button>
          </AccountAccess>
        </main>
      </div>
    </>
  );
}
