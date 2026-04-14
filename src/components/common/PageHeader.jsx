export default function PageHeader({ title, extra }) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 24,
      }}
    >
      <h2 style={{ margin: 0 }}>{title}</h2>
      {extra && <div>{extra}</div>}
    </div>
  );
}
