import { useEffect } from 'react'

export function useChart(title, mount) {
  useEffect(() => {
    document.title = title
    return mount()
  }, [title, mount])
}
