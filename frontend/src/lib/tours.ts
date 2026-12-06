import "driver.js/dist/driver.css";

export async function startWalkthrough() {
  const { driver } = await import("driver.js");
  const d = driver({
    showProgress: true,
    steps: [
      {
        element: "#sidebar-nav-dashboard",
        popover: {
          title: "Dashboard",
          description: "Track contacts reached, replies, response rate, weekly activity, and your daily outreach batch.",
        },
      },
      {
        element: "#sidebar-nav-people",
        popover: {
          title: "People",
          description: "Browse 1,158 Indian startup contacts ranked by vector similarity + shared college, branch, skills, and past companies.",
        },
      },
      {
        element: "#sidebar-nav-pipeline",
        popover: {
          title: "Pipeline",
          description: "Drag and drop contacts across Shortlisted → Drafted → Sent → Replied → Meeting → Closed.",
        },
      },
      {
        element: "#sidebar-nav-messages",
        popover: {
          title: "Messages",
          description: "Review grounded drafts, inspect the exact Facts Used, and send test-mode emails safely to your own inbox.",
        },
      },
      {
        element: "#sidebar-nav-meetings",
        popover: {
          title: "Meetings",
          description: "Log calls per contact, view them on a calendar, and download .ics invites.",
        },
      },
    ],
  });
  d.drive();
}

export async function startIntroduction() {
  const { driver } = await import("driver.js");
  const d = driver({
    showProgress: true,
    steps: [
      {
        popover: {
          title: "How Contacts Are Ranked",
          description: "ScoutIndia combines bge-small-en semantic vector similarity with rule-based signals: same college, college group (IIT/NIT/IIIT), branch, batch years, past companies, and skills.",
        },
      },
      {
        popover: {
          title: "Zero-Hallucination Drafting",
          description: "Every cold email is built strictly from verified shared facts shown in the Facts Used panel.",
        },
      },
      {
        popover: {
          title: "Test Mode Safeguard",
          description: "Sending is hard-blocked server-side to your own email address so real founders are never emailed during testing.",
        },
      },
    ],
  });
  d.drive();
}
