/**
 * Flat panel wrapper kept for backward compatibility.
 * Tilt, glassmorphism, and shadow depth have been removed.
 */
export default function Card({ as: Tag = 'section', alert = false, className = '', children, ...rest }) {
  return (
    <Tag
      className={`card p-3 ${alert ? 'card-alert' : ''} ${className}`}
      {...rest}
    >
      {children}
    </Tag>
  );
}
