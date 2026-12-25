import { Link } from 'react-router-dom'
export default function NotFound() { return <div className="narrow"><h1>No step here</h1><p className="lede">This address leads into the wall. The link may be old, or mistyped.</p><Link className="btn" to="/map">Back to the well</Link></div> }
