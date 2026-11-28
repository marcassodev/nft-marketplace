import type { ComponentProps } from 'react'

function NativeSelect(props: ComponentProps<'select'>) {
  return <span data-slot="native-select-wrapper" className="inline-flex min-w-0">
    <select data-slot="native-select" {...props} />
  </span>
}

function NativeSelectOption(props: ComponentProps<'option'>) {
  return <option data-slot="native-select-option" {...props} />
}

export { NativeSelect, NativeSelectOption }
