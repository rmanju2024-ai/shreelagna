type FeedbackParams = {
  hold?: string | string[];
  error?: string | string[];
  result?: string | string[];
};

const responseErrors = {
  incomplete: "Finish and verify your profile before accepting an interest.",
  unavailable: "This interest is no longer available to respond to.",
  sql: "We couldn’t save your response. Please try again.",
} as const;

export function interestFeedback({ hold, error, result }: FeedbackParams) {
  if (hold === "1") {
    return { message: "Your profile must be live before you can respond to an interest.", warn: true, profileLink: true };
  }
  if (typeof error === "string" && Object.hasOwn(responseErrors, error)) {
    return {
      message: responseErrors[error as keyof typeof responseErrors],
      warn: true,
      profileLink: error === "incomplete",
    };
  }
  if (result === "declined") {
    return { message: "Interest declined.", warn: false, profileLink: false };
  }
  return null;
}

export function interestResponseHref(section: FormDataEntryValue | null, feedback: { hold: "1" } | {
  error: keyof typeof responseErrors;
} | { result: "declined" }) {
  const query = new URLSearchParams(Object.entries(feedback));
  if (section !== "received") return `/app/interests?${query}`;
  query.set("s", section);
  return `/app/interests/all?${query}`;
}
