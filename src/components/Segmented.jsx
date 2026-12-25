// A row of choices where exactly one is selected
export default function Segmented({ legend, name, options, value, onChange }) {
  return (
    <fieldset>
      <legend className="mb-2 text-xl">{legend}</legend>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map(([option, label]) => (
          <label
            key={option}
            className="flex min-h-11 cursor-pointer items-center justify-center rounded-sm border border-line bg-panel/80 px-2 text-lg font-semibold has-checked:border-action has-checked:bg-action has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-signal"
          >
            <input type="radio" name={name} className="sr-only" checked={value === option} onChange={() => onChange(option)} />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
