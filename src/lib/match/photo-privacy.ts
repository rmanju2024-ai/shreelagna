export function photosVisible(input: {
  own?: boolean;
  staff?: boolean;
  hideUntilAccept?: boolean | null;
  accepted?: boolean;
  interestReceived?: boolean;
}): boolean {
  if (input.own || input.staff) return true;
  if (input.accepted) return true;
  return input.hideUntilAccept === false;
}

/** Discover needs a known privacy setting even when the working pair is accepted. */
export function discoverPhotosVisible(input: {
  own?: boolean;
  staff?: boolean;
  hideUntilAccept: unknown;
  accepted: boolean;
}): boolean {
  const known = typeof input.hideUntilAccept === "boolean";
  return photosVisible({
    own: input.own,
    staff: input.staff,
    hideUntilAccept: known ? input.hideUntilAccept as boolean : null,
    accepted: known && input.accepted,
  });
}

/** Full bio, family, kundali and partner preference — not the name, age, city intro. */
export function detailsVisible(input: {
  own?: boolean;
  staff?: boolean;
  hideUntilAccept?: boolean | null;
  accepted?: boolean;
}): boolean {
  if (input.own || input.staff) return true;
  if (input.accepted) return true;
  return input.hideUntilAccept === false;
}
