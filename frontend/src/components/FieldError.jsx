export function FieldError({ error }) {
  if (!error) return null;
  return (
    <p role="alert" className="mt-1 text-xs font-medium text-red-600">
      {error}
    </p>
  );
}
