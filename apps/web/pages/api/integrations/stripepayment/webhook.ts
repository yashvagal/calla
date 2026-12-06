import handler from "@calcom/app-store/stripepayment/api/webhook";

// Next reads this statically, so it has to be declared here rather than re-exported.
export const config = {
  api: {
    bodyParser: false,
  },
};

export default handler;
