import {Slot} from '@radix-ui/react-slot'
import {cva, type VariantProps} from 'class-variance-authority'
import {clsx} from 'clsx'
import {twMerge} from 'tailwind-merge'
import type {ComponentProps} from 'react'

const variants=cva('inline-flex items-center justify-center rounded-[6px] px-4 py-1.5 text-[12px] font-medium disabled:opacity-50',{
  variants:{variant:{primary:'',secondary:'btn-outline btn-sm'}},
  defaultVariants:{variant:'primary'}
})
export function Button({asChild=false,variant,className,...props}:ComponentProps<'button'>&VariantProps<typeof variants>&{asChild?:boolean}){
  const Component=asChild?Slot:'button'
  return <Component className={twMerge(clsx(variants({variant}),className))} {...props}/>
}
