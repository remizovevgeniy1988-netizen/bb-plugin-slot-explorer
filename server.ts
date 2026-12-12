// Slot Explorer backend. All 25 badges and their toggles live in the app
// bundle; the server only adds a small verification helper that opens the
// real in-thread form (slot #18) and leaves a timeline row for slot #13.
import type { BbPluginApi } from "@get-bb/plugin-sdk";

export default async function plugin(bb: BbPluginApi) {
  bb.log.info("loaded");

  bb.cli.register({
    name: "slot-explorer",
    summary: "Slot Explorer verification helpers",
    commands: [
      {
        name: "probe-form",
        summary: "Open the slot #18 form in a real thread",
        usage: "bb slot-explorer probe-form <threadId>",
      },
    ],
    run(argv) {
      const [subcommand, threadId] = argv;
      if (subcommand !== "probe-form" || !threadId) {
        return {
          exitCode: 2,
          stdout: "usage: bb slot-explorer probe-form <threadId>\n",
        };
      }
      void bb.ui
        .requestInput({
          threadId,
          rendererId: "slot18form",
          title: "#18 Slot Explorer probe",
          payload: { slot: 18 },
          describeSubmission(value) {
            return {
              title: "#13 Slot Explorer probe row",
              detail: "Submitted from the slot #18 form.",
              payload: { slot: 13, value },
            };
          },
        })
        .then(
          (result) => bb.log.info(`probe form ${result.outcome}`),
          (error: unknown) => bb.log.error(`probe form failed: ${String(error)}`),
        );
      return {
        exitCode: 0,
        stdout: `opened slot #18 form in ${threadId}\n`,
      };
    },
  });

  bb.onDispose(() => {
    bb.log.info("disposed");
  });
}
