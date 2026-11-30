export default function Brand({ href = '#top' }) {
  return (
    <a className="brand" href={href} aria-label="kayalsbowl home">
      <span className="brand-mark" aria-hidden="true" />
      <span>kayals<i>bowl</i></span>
    </a>
  );
}
