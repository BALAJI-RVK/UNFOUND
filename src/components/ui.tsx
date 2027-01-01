import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'

export function Button({ className = '', variant = 'primary', ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' }) {
  return <button type="button" className={`button button-${variant} ${className}`} {...props} />
}
export function OverlayClose({ children }: { children: ReactNode }) {
  return <Dialog.Close asChild><Button variant="secondary">{children}</Button></Dialog.Close>
}

export function Field({ label, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return <label className="field"><span>{label}</span><input {...props} /></label>
}

export function Overlay({ trigger, title, children, sheet = false }:
  { trigger: ReactNode; title: string; children: ReactNode; sheet?: boolean }) {
  return <Dialog.Root>
    <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="overlay" />
      <Dialog.Content className={sheet ? 'dialog sheet' : 'dialog'}>
        <div className="dialog-heading"><Dialog.Title>{title}</Dialog.Title>
          <Dialog.Close asChild><Button variant="ghost" aria-label="Close"><X size={19} /></Button></Dialog.Close>
        </div>
        <Dialog.Description className="sr-only">{title} options</Dialog.Description>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
}
