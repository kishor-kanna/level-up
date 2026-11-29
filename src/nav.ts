export type Page = 'dashboard' | 'checkin' | 'journal' | 'progression' | 'review' | 'party' | 'settings'

export interface NavProps {
  go: (page: Page, date?: string) => void
  date: string
  setDate: (d: string) => void
}
