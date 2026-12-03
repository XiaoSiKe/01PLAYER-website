'use client';

import { Children, Fragment, isValidElement, useEffect, useId, useMemo, useRef, useState } from 'react';
import Select from 'react-select';
import { FiChevronDown } from 'react-icons/fi';
import { useDeskLanguage } from './DeskLanguage';
import './desk-select.css';

const optionText = children => Children.toArray(children).map(child =>
  isValidElement(child) ? optionText(child.props.children) : String(child ?? '')).join('');

function optionsFrom(children, disabled = false) {
  return Children.toArray(children).flatMap(child => {
    if (!isValidElement(child)) return [];
    if (child.type === Fragment) return optionsFrom(child.props.children, disabled);
    if (child.type === 'optgroup') return [{ label: child.props.label,
      options: optionsFrom(child.props.children, disabled || child.props.disabled) }];
    if (child.type !== 'option') return [];
    const label = optionText(child.props.children);
    return [{ value: String(child.props.value ?? label), label, isDisabled: disabled || child.props.disabled }];
  });
}

export default function DeskSelect({ children, value, defaultValue, onChange, onInvalid, disabled, id, searchable = false, ...props }) {
  const { t } = useDeskLanguage();
  const instance = useId();
  const native = useRef(null);
  const control = useRef(null);
  const [portal, setPortal] = useState(null);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [inheritedDisabled, setInheritedDisabled] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const options = useMemo(() => optionsFrom(children), [children]);
  const flatOptions = options.flatMap(option => option.options || [option]);
  const [localValue, setLocalValue] = useState(() => String(defaultValue ?? value ?? flatOptions[0]?.value ?? ''));
  const selected = String(value === undefined ? localValue : value ?? '');

  useEffect(() => {
    setPortal(document.body);
    setReady(true);
    const node = native.current;
    const syncDisabled = () => {
      const blocked = node.matches(':disabled');
      setInheritedDisabled(blocked);
      if (blocked) setOpen(false);
    };
    const observer = new MutationObserver(syncDisabled);
    for (let parent = node; parent; parent = parent.parentElement) {
      if (parent === node || parent.tagName === 'FIELDSET') observer.observe(parent, { attributes: true, attributeFilter: ['disabled'] });
    }
    syncDisabled();
    const form = node.form;
    const reset = () => queueMicrotask(() => { setLocalValue(node.value); setInvalid(false); setOpen(false); });
    form?.addEventListener('reset', reset);
    return () => { observer.disconnect(); form?.removeEventListener('reset', reset); };
  }, []);

  return <div className="op-select">
    {!ready ? <button type="button" className="op-select__control op-select__control--initial" disabled
      aria-label={props['aria-label']} aria-labelledby={props['aria-labelledby']}>
      <span className="op-select__value-container"><span className="op-select__single-value">{flatOptions.find(option => option.value === selected)?.label || t('请选择')}</span></span>
      <span className="op-select__indicators"><FiChevronDown aria-hidden="true" /></span>
    </button> : <Select ref={control} instanceId={instance} inputId={id || instance + '-input'}
      aria-label={props['aria-label']} aria-labelledby={props['aria-labelledby']}
      aria-describedby={invalid ? instance + '-error' : props['aria-describedby']}
      aria-invalid={invalid || props['aria-invalid']}
      classNamePrefix="op-select" unstyled options={options}
      styles={{
        control: base => ({ ...base, minHeight: 44 }),
        menuPortal: base => ({ ...base, zIndex: 'calc(var(--z-modal, 30) + 10)' }),
      }}
      value={flatOptions.find(option => option.value === selected) || null}
      isDisabled={Boolean(disabled || inheritedDisabled)} isClearable={false}
      isSearchable={searchable} placeholder={t('请选择')}
      noOptionsMessage={() => t('没有匹配项')}
      menuPlacement="bottom" menuPosition="absolute" menuPortalTarget={portal}
      menuShouldScrollIntoView minMenuHeight={88} maxMenuHeight={288}
      menuIsOpen={open} onMenuOpen={() => { if (!native.current.matches(':disabled')) setOpen(true); }}
      onMenuClose={() => setOpen(false)}
      onChange={option => {
        const next = option?.value ?? '';
        if (native.current.matches(':disabled') || native.current.value === next) return;
        native.current.value = next;
        native.current.dispatchEvent(new Event('change', { bubbles: true }));
      }} />}
    <select {...props} aria-label={undefined} aria-labelledby={undefined} aria-describedby={undefined}
      id={instance + '-native'} ref={native} hidden aria-hidden="true" tabIndex={-1}
      disabled={disabled} {...(value === undefined ? { defaultValue } : { value })}
      onChange={event => { setLocalValue(event.target.value); setInvalid(false); onChange?.(event); }}
      onInvalid={event => {
        event.preventDefault(); setInvalid(true); control.current?.focus(); onInvalid?.(event);
      }}>{children}</select>
    {invalid && <span id={instance + '-error'} className="op-select-error" role="alert">{t('请选择')}</span>}
  </div>;
}
