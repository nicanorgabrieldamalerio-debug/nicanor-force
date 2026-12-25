const STYLES = {
  primary: 'bg-action hover:bg-action-hover text-white',
  secondary: 'border border-line bg-panel/80 hover:border-steel text-white',
};

export default function Button({ variant = 'secondary', className = '', ...props }) {
  return (
    <button
      type="button"
      className={`flex min-h-12 items-center justify-center gap-3 rounded-sm px-6 text-xl font-semibold transition-colors [&>svg]:shrink-0 disabled:opacity-50 ${STYLES[variant]} ${className}`}
      {...props}
    />
  );
}
