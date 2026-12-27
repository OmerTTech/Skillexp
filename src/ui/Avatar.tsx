/** The first letter on a colour that follows from the name. No photos: nothing to upload, nothing to check. */
export const hueOf = (name: string) => [...name].reduce((s, c) => s + c.charCodeAt(0), 0) % 8;
export const Avatar = ({ name, size = 56 }: { name: string; size?: number }) => {
  const hue = hueOf(name);
  return <span data-hue={hue} aria-hidden className="grid shrink-0 place-items-center rounded-full bg-(--hue) font-black text-(--face-ink) shadow-[0_4px_var(--deep)]" style={{ width: size, height: size, fontSize: size * 0.42 }}>{([...name.trim()][0] ?? '?').toLocaleUpperCase('az')}</span>;
};
