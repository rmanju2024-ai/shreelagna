import Image from "next/image";

/** Imaginary proposal for the sign-in card. Not a photograph of a real couple. */
export function ProposalScene({ decorative = false }: { decorative?: boolean }) {
  return (
    <Image
      className="proposal-scene"
      src="/graphics/proposal-rose.webp"
      alt={decorative ? "" : "A couple offering each other a rose"}
      width={560}
      height={560}
      sizes="(max-width: 640px) 0px, 12rem"
      loading={decorative ? "lazy" : "eager"}
      decoding="async"
      unoptimized
    />
  );
}
