import type { SVGProps } from 'react'

// Icons from the design: a 20×20 grid, 1.5 strokes in the current colour. Size with width/height.
export type IconProps = SVGProps<SVGSVGElement>

function Icon({ children, ...props }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      width={20}
      height={20}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      {children}
    </svg>
  )
}

export const ChevronDownIcon = (props: IconProps) => <Icon {...props}><path d="M5 8l5 5 5-5" /></Icon>
export const ChevronRightIcon = (props: IconProps) => <Icon {...props}><path d="M8 5l5 5-5 5" /></Icon>
export const ArrowRightIcon = (props: IconProps) => <Icon {...props}><path d="M4 10h12M11 5l5 5-5 5" /></Icon>
export const BackIcon = (props: IconProps) => <Icon {...props}><path d="M12 4l-6 6 6 6" /></Icon>
export const CheckIcon = (props: IconProps) => <Icon {...props}><path d="M4 10.5l4 4 8-9" /></Icon>
export const SearchIcon = (props: IconProps) => <Icon {...props}><circle cx="9" cy="9" r="5" /><path d="M13 13l4 4" /></Icon>
export const CopyIcon = (props: IconProps) => <Icon {...props}><rect x="7" y="7" width="10" height="10" rx="2" /><path d="M13 4.5V4a1 1 0 00-1-1H4a1 1 0 00-1 1v8a1 1 0 001 1h.5" /></Icon>
export const UndoIcon = (props: IconProps) => <Icon {...props}><path d="M7 4L3 8l4 4M3 8h9a5 5 0 010 10H9" /></Icon>
