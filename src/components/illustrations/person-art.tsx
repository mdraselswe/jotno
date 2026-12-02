import { cn } from "@/lib/utils";

export type ArtRole = "owner" | "vet" | "admin";
export type ArtGender = "female" | "male" | null;

/**
 * A friendly stand-in picture for someone without a photo: a smiling face
 * (hair by gender when they told us, a soft neutral look when not) with a
 * sign of their role: a paw for pet owners, a stethoscope for vets, a shield
 * for the team. Hairline SVG in currentColor with a primary accent, so it
 * follows light and dark. Decorative: the name next to it says who it is.
 */
export function PersonArt({
  role,
  gender = null,
  className,
}: {
  role: ArtRole;
  gender?: ArtGender;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      className={cn("size-full text-foreground/75", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* Shoulders */}
      <path d="M11 64c1.5-11 9.5-17.5 21-17.5S51.5 53 53 64" className="fill-card" />
      {role === "vet" ? (
        <g className="text-primary">
          {/* Coat collar and stethoscope */}
          <path d="M25.5 47.5 32 55l6.5-7.5" />
          <path d="M23 49c-1 6 2 10 5 11.5M41 49c1 6-2 10-5 11.5" />
          <circle cx="36" cy="60.5" r="2" className="fill-card" />
        </g>
      ) : null}
      {/* Long hair falls behind the face */}
      {gender === "female" ? (
        <path
          d="M19.5 29c-2 9-1 15 3 19 2-4 2-8 1.5-12M44.5 29c2 9 1 15-3 19-2-4-2-8-1.5-12"
          className="fill-foreground/70"
        />
      ) : null}
      {/* Face */}
      <circle cx="32" cy="29" r="12.5" className="fill-card" />
      {gender === "female" ? (
        <path
          d="M19.6 29.5C18.8 19 24.5 14 32 14s13.2 5 12.4 15.5c-2.6-6-6.8-9-12.4-9-3.2 0-6 1.2-7.8 3.4-1.5 1.7-3.3 3.6-4.6 5.6Z"
          className="fill-foreground/70"
        />
      ) : gender === "male" ? (
        <path
          d="M20 26.5C20.3 18.6 25.4 14.5 32 14.5s11.7 4.1 12 12c-2.8-3.8-6.7-5.4-12-5.4s-9.2 1.6-12 5.4Z"
          className="fill-foreground/70"
        />
      ) : (
        <path d="M28 17.5c1.6-2.4 6.4-2.4 8 0" />
      )}
      {/* Eyes, cheeks, smile */}
      <circle cx="27.3" cy="29.5" r="1.3" className="fill-current" stroke="none" />
      <circle cx="36.7" cy="29.5" r="1.3" className="fill-current" stroke="none" />
      <circle cx="24.6" cy="33" r="2.1" className="fill-primary/25" stroke="none" />
      <circle cx="39.4" cy="33" r="2.1" className="fill-primary/25" stroke="none" />
      <path d="M28.8 33.8c1.9 1.9 4.5 1.9 6.4 0" />
      {role === "owner" ? (
        <g className="text-primary" stroke="none">
          {/* Paw */}
          <circle cx="50" cy="50" r="7.5" className="fill-card" stroke="currentColor" strokeWidth="1.5" />
          <ellipse cx="50" cy="52" rx="2.6" ry="2.1" className="fill-current" />
          <circle cx="46.6" cy="48.6" r="1.1" className="fill-current" />
          <circle cx="48.7" cy="46.8" r="1.1" className="fill-current" />
          <circle cx="51.3" cy="46.8" r="1.1" className="fill-current" />
          <circle cx="53.4" cy="48.6" r="1.1" className="fill-current" />
        </g>
      ) : role === "admin" ? (
        <g className="text-primary">
          {/* Shield */}
          <path d="M50 42.5 56 45v4.5c0 4-2.6 6.8-6 8-3.4-1.2-6-4-6-8V45Z" className="fill-card" />
          <path d="m47.4 50 1.8 1.8 3.4-3.6" />
        </g>
      ) : null}
    </svg>
  );
}
