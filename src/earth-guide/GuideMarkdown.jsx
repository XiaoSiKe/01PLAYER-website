import { isValidElement, useMemo, useRef, useState } from 'react';
import { FiLink } from 'react-icons/fi';
import Markdown from 'react-markdown';
import rehypeSlug from 'rehype-slug';
import SpecularButton from '../SpecularButton';


const headingPrefix = 'guide-heading-';
const headingPlugins = [[rehypeSlug, { prefix: headingPrefix }]];

export function readArticle(id, source) {
  return source ?? {};
}

export function findArticleHeading(fragment) {
  try {
    return document.getElementById(headingPrefix + decodeURIComponent(fragment));
  } catch {
    return null;
  }
}

export function GuideHeading({ as: Heading, id, href, children }) {
  return <div className="guide-heading">
    <Heading id={id} tabIndex={-1}>{children}</Heading>
    <a className="guide-heading-link" href={href} aria-label="本标题的链接">
      <FiLink aria-hidden="true" />
    </a>
  </div>;
}

function GuideCommand({ command }) {
  const code = useRef(null);
  const [status, setStatus] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setStatus('已复制命令。');
    } catch {
      const selection = window.getSelection();
      if (!selection || !code.current) return;
      const range = document.createRange();
      range.selectNodeContents(code.current);
      selection.removeAllRanges();
      selection.addRange(range);
      setStatus('已选中命令，可手动复制。');
    }
  }
  return <>
    <div className="guide-command">
      <code ref={code}>{command}</code>
      <SpecularButton size="sm" onClick={copy}>复制命令</SpecularButton>
    </div>
    {status && <p className="guide-copy-status" role="status">{status}</p>}
  </>;
}

export function GuideMarkdown({ chapterId, body }) {
  const components = useMemo(() => {
    const renderHeading = ({ node, id, children }) => {
      const fragment = id.slice(headingPrefix.length);
      return <GuideHeading as={node.tagName} id={id} href={`#${chapterId}/${encodeURIComponent(fragment)}`}>
        {children}
      </GuideHeading>;
    };
    return {
      h1: renderHeading, h2: renderHeading, h3: renderHeading,
      h4: renderHeading, h5: renderHeading, h6: renderHeading,
      pre({ node, children, ...props }) {
        if (isValidElement(children) && /^language-(?:sh|bash|shell)$/.test(children.props.className) &&
            typeof children.props.children === 'string') {
          return <GuideCommand command={children.props.children.trimEnd()} />;
        }
        return <pre {...props}>{children}</pre>;
      },
      a({ node, href, children, ...props }) {
        const destination = href?.startsWith('#') ? `#${chapterId}/${href.slice(1)}` : href;
        return <a href={destination} {...props}>{children}</a>;
      },
    };
  }, [chapterId]);

  return <div className="guide-markdown">
    <Markdown components={components} rehypePlugins={headingPlugins} skipHtml>{body}</Markdown>
  </div>;
}
