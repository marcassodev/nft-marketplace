import type { ComponentProps } from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'

const buttonVariants = cva('', {
  variants: {
    variant: { default: 'primary', outline: 'outline', ghost: 'plain' },
  },
  defaultVariants: { variant: 'default' },
})

function Button({ asChild = false, className, variant = 'default', ...props }:
  ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Component = asChild ? Slot : 'button'
  return <Component data-slot="button" data-variant={variant} className={buttonVariants({ variant, className })} {...props} />
}

export { Button }
