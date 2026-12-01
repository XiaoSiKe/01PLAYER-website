import { useSyncExternalStore } from 'react';
import { FiArrowLeft } from 'react-icons/fi';

const query = '(max-width: 760px)';
const subscribe = callback => {
  const media = window.matchMedia(query);
  media.addEventListener('change', callback);
  return () => media.removeEventListener('change', callback);
};
const snapshot = () => window.matchMedia(query).matches;
const serverSnapshot = () => false;
export const mobileReturnStyle = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  padding: 0, flexShrink: 0, borderRadius: 18, border: 0, background: 'transparent',
  color: 'var(--site-ink, currentColor)',
  width: 44, minWidth: 44, height: 44, minHeight: 44, maxHeight: 44,
  boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--site-ink) 22%, transparent)' };

export default function useReturnControl(label) {
  const mobile = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  return { mobile, style: mobile ? mobileReturnStyle : undefined,
    surfaceProps: mobile ? { staticShine: true, shineOnInteraction: false } : {},
    content: mobile ? <FiArrowLeft aria-hidden="true" style={{ width: 18, height: 18, flex: '0 0 18px', strokeWidth: 2 }} /> : label };
}
