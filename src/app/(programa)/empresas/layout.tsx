import type { ReactNode } from 'react'
import { Marco } from '../marco'

export default function Diseno({ children }: { children: ReactNode }) {
  return <Marco>{children}</Marco>
}
