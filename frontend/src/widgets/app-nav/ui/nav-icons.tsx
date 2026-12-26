import type { SVGProps } from 'react'

// Icons from the design: 20×20 strokes in the current colour.
function Icon({ children, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden="true"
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

export type NavIcon = (props: SVGProps<SVGSVGElement>) => React.JSX.Element

export const HomeIcon: NavIcon = (props) => <Icon {...props}><path d="M3 8.5L10 3l7 5.5V17H3z" /></Icon>

export const CatchUpIcon: NavIcon = (props) => (
  <Icon {...props}><rect x="3" y="8" width="14" height="9" rx="2" /><path d="M5 5h10M7 2h6" /></Icon>
)

export const ActivityIcon: NavIcon = (props) => <Icon {...props}><path d="M3 5h14M3 10h14M3 15h9" /></Icon>

export const TreasuryIcon: NavIcon = (props) => <Icon {...props}><path d="M3 8l7-5 7 5zM5 8v6M10 8v6M15 8v6M3 17h14" /></Icon>

export const CategoriesIcon: NavIcon = (props) => <Icon {...props}><path d="M4 4v9a3 3 0 003 3h2M4 7h5M12 5h5M12 16h5" /></Icon>
