import React from 'react';
import type { ButtonStyleId } from '../tokens/types';
import { useSiteSystem } from '../theme/ThemeProvider';

export interface ButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'style'> {
  /** Force a specific style; otherwise the site's chosen button token is used. */
  styleId?: ButtonStyleId;
  tone?: 'primary' | 'secondary' | 'tertiary';
  icon?: React.ReactNode;
  block?: boolean;
  href?: string;
}

export function Button({
  styleId, tone = 'primary', icon, block, href, children, className = '', ...rest
}: ButtonProps) {
  const { system } = useSiteSystem();
  const id = styleId ?? system.button;
  const cls = [
    'btn',
    `btn--${tone}`,
    block ? 'btn--block' : '',
    icon && (id === 'btn.icon-lead' || id === 'btn.text') ? 'btn--has-icon' : '',
    className,
  ].filter(Boolean).join(' ');

  const inner = (
    <>
      {icon ? <span className="btn__icon" aria-hidden>{icon}</span> : null}
      <span className="btn__label">{children}</span>
    </>
  );

  if (href) return <a className={cls} data-btn={id} href={href}>{inner}</a>;
  return <button className={cls} data-btn={id} type="button" {...rest}>{inner}</button>;
}