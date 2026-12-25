import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode
} from 'react'
import { createPortal } from 'react-dom'
import { modalLayers } from '../modalLayers'

type Variant = 'primary' | 'ghost' | 'quiet' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-ember text-ink font-semibold hover:bg-ember-hover active:bg-ember-deep disabled:bg-raised disabled:text-muted',
  ghost: 'border border-line text-fg hover:bg-raised hover:border-[#3a5664] disabled:text-muted',
  quiet: 'text-muted hover:text-fg hover:bg-raised disabled:opacity-50',
  danger: 'bg-danger text-ink font-semibold hover:bg-[#ff7884] disabled:opacity-50'
}

export function Button({
  variant = 'ghost',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }): React.JSX.Element {
  return (
    <button
      type="button"
      className={`inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-md px-3 text-sm whitespace-nowrap transition-colors disabled:cursor-not-allowed ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  )
}

const CONTROLS = new Set(['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'])

/** The first enabled control or link under `el`, in document order (text nodes skipped). */
function firstControl(el: Element): HTMLElement | null {
  for (const child of Array.from(el.children) as HTMLElement[]) {
    const tag = child.tagName?.toUpperCase()
    if (!tag) continue
    if (
      CONTROLS.has(tag)
        ? child.getAttribute('disabled') === null
        : tag === 'A' && child.getAttribute('href') !== null
    )
      return child
    const inner = firstControl(child)
    if (inner) return inner
  }
  return null
}

/**
 * Centered modal dialog: the rest of the window (except the titlebar) is inert while it is open,
 * Escape and a click on the backdrop close it, and focus returns where it was.
 */
export function Modal({
  title,
  onClose,
  children,
  footer,
  width = 'w-[440px]'
}: {
  title: string
  onClose(): void
  children: ReactNode
  footer?: ReactNode
  width?: string
}): React.JSX.Element {
  const layerRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  useEffect(() => {
    const layer = layerRef.current
    const dialog = dialogRef.current
    if (!layer || !dialog) return
    const returnFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
    modalLayers.open(layer)
    dialog.show()
    // Chrome can focus the scrolling body itself; the first control inside it is more useful.
    if (bodyRef.current && document.activeElement === bodyRef.current)
      firstControl(bodyRef.current)?.focus()
    // Keep an autoFocus field's focus; otherwise focus the dialog so keys reach it.
    if (!dialog.contains(document.activeElement) || document.activeElement === bodyRef.current)
      dialog.focus()
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return
      if (modalLayers.isTop(layer)) {
        e.preventDefault()
        closeRef.current()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      dialog.close()
      modalLayers.close(layer)
      if (returnFocus?.isConnected) returnFocus.focus()
    }
  }, [])
  return createPortal(
    <div
      ref={layerRef}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      // The top padding keeps the dialog clear of the 38px titlebar, which sits above this layer.
      className="fixed inset-0 z-[55] flex bg-[#061014]/70 p-4 pt-[54px] backdrop-blur-[2px]"
    >
      <dialog
        ref={dialogRef}
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-label={title ? undefined : 'Dialog'}
        tabIndex={-1}
        className={`${width} relative m-auto flex max-h-full max-w-full flex-col overflow-hidden rounded-xl border border-line bg-panel p-0 text-fg shadow-[0_24px_64px_-16px_rgba(0,0,0,0.7)] outline-none [animation:dialog-in_160ms_ease-out]`}
      >
        {/* The title and the buttons stay put; only the body scrolls. */}
        <h2
          id={titleId}
          className="shrink-0 border-b border-line px-5 pt-5 pr-14 pb-4 text-base font-semibold tracking-tight"
        >
          {title}
        </h2>
        <div
          ref={bodyRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-4 pb-5 text-sm text-muted"
        >
          {children}
        </div>
        {footer && (
          <div className="flex shrink-0 justify-end gap-2 border-t border-line bg-ink/40 px-5 py-3">
            {footer}
          </div>
        )}
        {/* Last in tab order, so opening a dialog still focuses its first field. */}
        <button
          type="button"
          aria-label="Close"
          title="Close"
          onClick={onClose}
          className="absolute top-3.5 right-3.5 grid size-8 place-items-center rounded-md text-muted hover:bg-raised hover:text-fg"
        >
          <Icon name="close" />
        </button>
      </dialog>
    </div>,
    document.body
  )
}

export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  onConfirm,
  onClose
}: {
  title: string
  body: ReactNode
  confirmLabel: string
  onConfirm(): void
  onClose(): void
}): React.JSX.Element {
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              onConfirm()
              onClose()
            }}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {body}
    </Modal>
  )
}

const ICONS = {
  search:
    'M11 4a7 7 0 1 0 4.2 12.6l4.1 4.1 1.4-1.4-4.1-4.1A7 7 0 0 0 11 4Zm0 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10Z',
  gear: 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.48.48 0 0 0-.59.22L2.74 8.87a.47.47 0 0 0 .12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.47.47 0 0 0-.12-.61l-2.01-1.58ZM12 15.6a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2Z',
  plus: 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6V5Z',
  star: 'm12 17.3 6.2 3.7-1.6-7 5.4-4.7-7.2-.6L12 2 9.2 8.7 2 9.3l5.4 4.7-1.6 7 6.2-3.7Z',
  back: 'M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20v-2Z',
  dots: 'M12 7.5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm0 6a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm0 6a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Z',
  play: 'M8 5.5v13a.5.5 0 0 0 .8.4l10-6.5a.5.5 0 0 0 0-.8l-10-6.5a.5.5 0 0 0-.8.4Z',
  folder: 'M3 6a2 2 0 0 1 2-2h4.6l2 2H19a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6Z',
  upload: 'M12 3 6.5 8.5l1.4 1.4L11 6.8V16h2V6.8l3.1 3.1 1.4-1.4L12 3ZM4 18h16v2H4v-2Z',
  grid: 'M4 4h7v7H4V4Zm9 0h7v7h-7V4ZM4 13h7v7H4v-7Zm9 0h7v7h-7v-7Z',
  warn: 'M12 3 1.5 21h21L12 3Zm-1 6h2v6h-2V9Zm0 8h2v2h-2v-2Z',
  close:
    'm6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6 10.6 12 5 6.4 6.4 5Z',
  copy: 'M8 3h11a2 2 0 0 1 2 2v11h-2V5H8V3ZM5 7h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z',
  download: 'M11 3h2v9.2l3.1-3.1 1.4 1.4L12 16l-5.5-5.5 1.4-1.4 3.1 3.1V3ZM4 18h16v2H4v-2Z',
  thumb:
    'M2 10h4v11H2V10Zm6 11V9.6l4.6-6.9a1.5 1.5 0 0 1 2.7 1.1L14.4 9H20a2 2 0 0 1 2 2.3l-1.3 8A2 2 0 0 1 18.7 21H8Z',
  external:
    'M14 3h7v7h-2V6.4l-8.3 8.3-1.4-1.4L17.6 5H14V3ZM5 5h6v2H5v12h12v-6h2v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
  check: 'm9.5 16.2-4.2-4.2-1.4 1.4 5.6 5.6 11.4-11.4-1.4-1.4-10 10Z',
  github:
    'M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.33c-2.22.48-2.69-1.07-2.69-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.8.06 1.23.83 1.23.83.71 1.22 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.77-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.28.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 8 0Z',
  refresh:
    'M12 4a8 8 0 0 1 7.4 5H17v2h6V5h-2v2.3A10 10 0 0 0 2 12h2a8 8 0 0 1 8-8Zm8 8a8 8 0 0 1-15.4 3H7v-2H1v6h2v-2.3A10 10 0 0 0 22 12h-2Z'
} as const

export type IconName = keyof typeof ICONS

/** Icons drawn on a grid other than the default 24×24. */
const VIEWBOX: Partial<Record<IconName, string>> = { github: '0 0 16 16' }

export function Icon({
  name,
  className = 'size-4'
}: {
  name: IconName
  className?: string
}): React.JSX.Element {
  return (
    <svg
      viewBox={VIEWBOX[name] ?? '0 0 24 24'}
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path fillRule="evenodd" d={ICONS[name]} />
    </svg>
  )
}

/** A small spinning ring in the current text color, for buttons that are waiting. */
export function Spinner({ className = 'size-4' }: { className?: string }): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`animate-spin ${className}`}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

export interface MenuItem {
  label: string
  onSelect(): void
  danger?: boolean
  /** Shown but can't be chosen. */
  disabled?: boolean
  /** Set (true or false) to make this a radio-style item; true shows a check mark. */
  checked?: boolean
  /** With `checked`, an on/off item (a checkbox) instead of one of a radio group. */
  toggle?: boolean
  /** Draws a divider above the item to start a new group. */
  divider?: boolean
  /** Shown before the label, e.g. a small game cover. */
  icon?: ReactNode
  /** React key when labels can repeat; defaults to the label. */
  id?: string
}

/** A small popover menu anchored to a trigger; closes on outside click or Escape. */
export function Menu({
  label,
  items,
  className = '',
  position = 'relative',
  trigger,
  triggerClassName,
  align = 'auto'
}: {
  label: string
  items: MenuItem[]
  className?: string
  /** Tailwind position class for the trigger; an absolute one is still the dropdown's anchor. */
  position?: string
  /** Contents of the trigger in place of the ⋮ icon. */
  trigger?: ReactNode
  /** Classes for the trigger in place of the icon button's. */
  triggerClassName?: string
  /** Which edge of the trigger the dropdown lines up with; auto avoids clipping on the left. */
  align?: 'auto' | 'left'
}): React.JSX.Element {
  const [up, setUp] = useState(false)
  const [alignLeft, setAlignLeft] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const ref = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const close = (e: Event): void => {
      const el = ref.current
      if (!el?.open) return
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !el.contains(e.target as Node))
        el.open = false
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [])
  return (
    <details
      ref={ref}
      className={`${position} ${className}`}
      onToggle={(e) => {
        // Open upward when the trigger sits in the lower part of the viewport, so the last
        // rows of a scrolling list don't clip the dropdown.
        if (e.currentTarget.open) {
          const r = e.currentTarget.getBoundingClientRect()
          setUp(r.bottom > window.innerHeight * 0.6)
          // A wide menu near the window's left edge opens rightward instead of being clipped.
          const menuWidth = menuRef.current?.offsetWidth ?? 0
          setAlignLeft(align === 'left' || r.right - menuWidth < 0)
        }
      }}
    >
      <summary
        aria-label={label}
        title={label}
        className={`cursor-pointer list-none [&::-webkit-details-marker]:hidden ${
          triggerClassName ??
          'grid size-8 place-items-center rounded-md text-muted hover:bg-raised hover:text-fg'
        }`}
      >
        {trigger ?? <Icon name="dots" />}
      </summary>
      <div
        ref={menuRef}
        role="menu"
        className={`absolute ${alignLeft ? 'left-0' : 'right-0'} z-20 ${MENU_PANEL} ${
          up ? 'bottom-full mb-1' : 'mt-1'
        }`}
      >
        <MenuRows
          items={items}
          onPick={() => {
            if (ref.current) ref.current.open = false
          }}
        />
      </div>
    </details>
  )
}

/** The surface a dropdown or right-click menu draws its rows on. */
export const MENU_PANEL =
  'min-w-40 overflow-hidden whitespace-nowrap rounded-lg border border-line bg-raised py-1 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.6)]'

/**
 * A menu's rows. `keepFocus` leaves focus where it was when a row is clicked, so an edit command
 * from the right-click menu still acts on the text field.
 */
export function MenuRows({
  items,
  onPick,
  keepFocus = false
}: {
  items: MenuItem[]
  /** Called before the item's own onSelect, to close the menu. */
  onPick(): void
  keepFocus?: boolean
}): React.JSX.Element {
  const hasChecks = items.some((i) => i.checked !== undefined)
  return (
    <>
      {items.map((item) => (
        <Fragment key={item.id ?? item.label}>
          {item.divider && <div role="separator" className="my-1 h-px bg-line" />}
          <button
            type="button"
            role={
              item.checked === undefined
                ? 'menuitem'
                : item.toggle
                  ? 'menuitemcheckbox'
                  : 'menuitemradio'
            }
            aria-checked={item.checked}
            disabled={item.disabled}
            onMouseDown={keepFocus ? (e) => e.preventDefault() : undefined}
            onClick={() => {
              onPick()
              item.onSelect()
            }}
            className={`flex w-full items-center gap-2 py-1.5 pr-4 text-left text-sm hover:bg-line/60 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent ${
              hasChecks ? 'pl-2' : 'pl-3'
            } ${item.danger ? 'text-danger' : 'text-fg'}`}
          >
            {hasChecks && (
              <span className="grid size-4 shrink-0 place-items-center text-ember">
                {item.checked && <Icon name="check" className="size-3.5" />}
              </span>
            )}
            {item.icon}
            {item.label}
          </button>
        </Fragment>
      ))}
    </>
  )
}

/** An on/off switch. */
export function Toggle({
  checked,
  disabled,
  label,
  title,
  onChange
}: {
  checked: boolean
  disabled?: boolean
  label: string
  title?: string
  onChange(value: boolean): void
}): React.JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={title}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        checked ? 'bg-ember' : 'bg-line'
      }`}
    >
      <span
        className={`absolute top-0.5 left-0.5 size-4 rounded-full bg-fg shadow transition-transform ${
          checked ? 'translate-x-4' : ''
        }`}
      />
    </button>
  )
}
