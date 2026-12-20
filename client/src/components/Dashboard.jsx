import Nav from '../Nav.jsx'

export default function Dashboard({ pageClass, boot, children }) {
  return (
    <main className={pageClass ? `wrap ${pageClass}` : 'wrap'}>
      <Nav />
      <div id="boot" className="boot">{boot}</div>
      <div id="app" hidden>{children}</div>
    </main>
  )
}
