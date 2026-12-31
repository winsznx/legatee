export function Diff({ text }: { text: string }) {
  return (
    <pre className="overflow-x-auto bg-sheet p-3 text-[0.82rem] leading-snug">
      {text.split("\n").map((line, index) => {
        const mark = /^(\+\+\+|---|@@|diff|Index|=)/.test(line) ? "text-faded" : line.startsWith("+") ? "font-bold" : line.startsWith("-") ? "text-oxblood line-through decoration-1" : "";
        return (
          <span key={index} className={`block ${mark}`}>
            {line || " "}
          </span>
        );
      })}
    </pre>
  );
}
