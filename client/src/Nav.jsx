import { NavLink } from 'react-router-dom'

export default function Nav() {
  return (
    <nav>
      <NavLink to="/" end>← Home</NavLink>
      <NavLink to="/mvrv">MVRV Z-Score</NavLink>
      <NavLink to="/200wma">200-week MA</NavLink>
      <NavLink to="/fng">Fear & Greed</NavLink>
    </nav>
  )
}
