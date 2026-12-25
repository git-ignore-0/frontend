import assert from "node:assert/strict";
import { test } from "node:test";
import { signedIn, withAccount } from "./helpers/account-page.mjs";
import { deferred } from "./helpers/address-tab.mjs";
import { stubInView } from "./helpers/intersection-observer.mjs";

const CODE = "NFVABC2345";
const invitee = (id) => ({
  id,
  name: `Bạn ${id}`,
  date: "2026-12-01T03:00:00Z",
});
const referrals = ({ invitees = [], next = null, ...rest } = {}) => ({
  code: "ABCDEF2345",
  referrer: null,
  canEnterReferrer: true,
  invitedCount: invitees.length,
  invitees,
  pagination: { invitees: { nextCursor: next, total: invitees.length } },
  ...rest,
});
/** What the Backend answers to a recorded code: no list. */
const linked = {
  code: "ABCDEF2345",
  referrer: { id: "u1", name: "Lan" },
  canEnterReferrer: false,
  invitedCount: 0,
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The Referral tab on the real account page. `answer` replies to each code sent and `codes` holds
 * them; `copied` holds what was copied, and `clipboard: false` refuses it. `media` lists the media
 * queries that match, and `share` is the device's own share sheet.
 */
async function withReferrals(t, options, run) {
  // Compare elements inside `assert.ok`: a failed comparison would print the whole document.
  const {
    locale = "vi",
    search = "?tab=referrals",
    draft,
    narrow,
    data = referrals(),
    answer = () => linked,
    service = {},
    media = [],
    share,
    clipboard = true,
  } = options;
  const codes = [];
  const copied = [];
  let matching = media;
  const listeners = new Set();
  const restore = stubInView();
  try {
    await withAccount(
      t,
      {
        url: `/account/${locale}${search}`,
        narrow,
        stubs: {
          "@/account/referrals-service": {
            getReferrals: async () => data,
            applyReferralCode: async ({ code }) => {
              codes.push(code);
              return answer(codes.length);
            },
            ...service,
          },
        },
        prepare(window) {
          window.matchMedia = (query) => ({
            get matches() {
              return matching.includes(query);
            },
            addEventListener: (_type, listener) => listeners.add(listener),
            removeEventListener: (_type, listener) => listeners.delete(listener),
          });
          if (share) window.navigator.share = share;
          window.navigator.clipboard = {
            async writeText(value) {
              if (!clipboard) throw Error("denied");
              copied.push(value);
            },
          };
        },
      },
      async (page) => {
        const { document, window, act, press } = page;
        const named = (root, name) =>
          [...(root?.querySelectorAll("button, a") ?? [])].find(
            (item) => (item.getAttribute("aria-label") ?? item.textContent) === name,
          );
        const dialog = () => document.querySelector('[role="dialog"]');
        const input = () => page.pane().querySelector('input[name="referrerCode"]');
        const settle = () => act(() => wait(20));
        /** Writes like the browser does: past React's own record of the value. */
        const enter = (element, value, init = {}, caret = value.length) =>
          act(async () => {
            const { set } = Object.getOwnPropertyDescriptor(
              Object.getPrototypeOf(element),
              "value",
            );
            set.call(element, value);
            element.setSelectionRange(caret, caret);
            element.dispatchEvent(new window.InputEvent("input", { bubbles: true, ...init }));
          });
        await settle();
        if (draft) await enter(input(), draft);
        await run({
          ...page,
          codes,
          copied,
          dialog,
          input,
          enter,
          settle,
          closed: () => act(() => wait(300)),
          async setMedia(value) {
            matching = value;
            await act(async () => {
              for (const listener of listeners) listener({ matches: value.length > 0 });
            });
          },
          title: () => page.pane().querySelector("h2"),
          button: (name) => named(page.pane(), name),
          inDialog: (name) => named(dialog(), name),
          text: () => page.pane().textContent,
          alert: () => page.pane().querySelector('[role="alert"]')?.textContent,
          toast: () => document.querySelector("[data-tone]")?.textContent ?? "",
          state: () => page.pane().querySelector("[data-state]:not([data-list-end])"),
          rows: () =>
            [...page.pane().querySelectorAll("li")].map((li) =>
              [...li.querySelectorAll("span")]
                .filter((item) => !item.children.length)
                .map((item) => item.textContent),
            ),
          count: () => page.pane().querySelector("dl").textContent,
          async submit(times = 1) {
            const button = named(page.pane(), locale === "vi" ? "Xác nhận mã" : "Confirm code");
            await act(async () => {
              button.focus();
              // `click` cancels what the browser does next, so the submit is sent here.
              for (let time = 0; time < times && !button.disabled; time += 1)
                button.form.dispatchEvent(
                  new window.Event("submit", { bubbles: true, cancelable: true }),
                );
            });
            await settle();
          },
          async escape() {
            await act(async () =>
              document.activeElement.dispatchEvent(
                new window.KeyboardEvent("keydown", {
                  key: "Escape",
                  bubbles: true,
                  cancelable: true,
                }),
              ),
            );
            await act(() => wait(300));
          },
          openShare: () => press(named(page.pane(), locale === "vi" ? "Chia sẻ" : "Share")),
        });
      },
    );
  } finally {
    restore();
  }
}

const PROGRAM = {
  vi: {
    titles: [
      "Giới thiệu bạn bè",
      "Mời bạn bè, nhận điểm thưởng",
      "Mã giới thiệu của bạn",
      "Nhập mã người giới thiệu",
      "Chương trình hoạt động thế nào?",
      "Điều kiện nhận điểm",
    ],
    rewards: ["100 điểm", "+50 điểm"],
    history: "Lịch sử giới thiệu",
  },
  en: {
    titles: [
      "Refer friends",
      "Invite friends, earn points",
      "Your referral code",
      "Enter a referrer code",
      "How it works",
      "Conditions for earning points",
    ],
    rewards: ["100 points", "+50 points"],
    history: "Referral history",
  },
};
for (const [locale, copy] of Object.entries(PROGRAM)) {
  test(`${locale}: the program, the code, three steps and five conditions`, async (t) => {
    await withReferrals(t, { locale }, async (page) => {
      const texts = (selector) =>
        [...page.pane().querySelectorAll(selector)].map((item) => item.textContent);
      assert.deepEqual(texts("h2, h3"), copy.titles);
      assert.deepEqual(texts("dt"), copy.rewards);
      assert.ok(page.text().includes("ABCDEF2345"));
      assert.ok(page.button(copy.history));
      const [steps, conditions] = page.pane().querySelectorAll("ol");
      assert.equal(steps.children.length, 3);
      assert.equal(conditions.children.length, 5);
      // No copy key without its text.
      assert.doesNotMatch(page.text(), /ref\./);
    });
  });
}

test("without a code there is nothing to copy or share", async (t) => {
  await withReferrals(t, { data: referrals({ code: "" }) }, async (page) => {
    assert.ok(page.text().includes("Chưa có mã giới thiệu"));
    assert.ok(!page.button("Sao chép"));
    assert.ok(!page.button("Chia sẻ"));
  });
});

test("a linked account shows its referrer, one that may not link only a note", async (t) => {
  const data = referrals({ referrer: { id: "u1", name: "Lan" }, canEnterReferrer: false });
  await withReferrals(t, { data }, async (page) => {
    assert.ok(!page.input());
    assert.ok(page.text().includes("Người giới thiệu của bạnLan"));
  });
  await withReferrals(t, { data: referrals({ canEnterReferrer: false }) }, async (page) => {
    assert.ok(!page.input());
    assert.ok(page.text().includes("Tài khoản hiện chưa đủ điều kiện nhập mã người giới thiệu."));
    assert.ok(!page.text().includes("Nhập mã người giới thiệu"));
  });
});

test("the button waits for a whole code", async (t) => {
  await withReferrals(t, {}, async (page) => {
    const disabled = () => page.button("Xác nhận mã").disabled;
    assert.equal(disabled(), true);
    await page.enter(page.input(), "NFVABC234");
    assert.equal(disabled(), true);
    await page.enter(page.input(), CODE);
    assert.equal(disabled(), false);
  });
});

test("pasted ' nfvabc2345 ' becomes NFVABC2345", async (t) => {
  await withReferrals(t, {}, async (page) => {
    await page.enter(page.input(), " nfvabc2345 ");
    assert.equal(page.input().value, CODE);
    await page.submit();
    assert.deepEqual(page.codes, [CODE]);
  });
});

test("typing in the middle of the code keeps the caret there", async (t) => {
  await withReferrals(t, { draft: "NFV2345" }, async (page) => {
    await page.enter(page.input(), "NFVa2345", {}, 4);
    assert.equal(page.input().value, "NFVA2345");
    assert.equal(page.input().selectionStart, 4);
  });
});

test("composition is not interrupted", async (t) => {
  await withReferrals(t, {}, async (page) => {
    const input = page.input();
    for (const value of ["n", "nf", "nfv"]) {
      await page.enter(input, value, { isComposing: true });
      assert.equal(input.value, value);
    }
    await page.act(async () =>
      input.dispatchEvent(new page.window.CompositionEvent("compositionend", { bubbles: true })),
    );
    assert.equal(input.value, "NFV");
    await page.enter(input, "NFVabc2345");
    assert.equal(input.value, CODE);
  });
});

test("a refused code stays, with the reason tied to the input", async (t) => {
  const reasons = {
    invalid_referral_code: "Mã giới thiệu không hợp lệ.",
    self_referral: "Bạn không thể dùng mã giới thiệu của chính mình.",
    referrer_already_assigned: "Tài khoản đã có người giới thiệu.",
    offline: "Không thể ghi nhận mã giới thiệu. Vui lòng thử lại.",
  };
  const codes = Object.keys(reasons);
  const answer = (time) => Promise.reject(Error(codes[time - 1]));
  await withReferrals(t, { draft: CODE, answer }, async (page) => {
    for (const reason of Object.values(reasons)) {
      await page.submit();
      assert.equal(page.alert(), reason);
      assert.equal(page.input().value, CODE);
      assert.equal(page.input().getAttribute("aria-invalid"), "true");
      const described = page.input().getAttribute("aria-describedby");
      assert.equal(page.document.getElementById(described).textContent, reason);
      assert.equal(page.button("Xác nhận mã").disabled, false);
    }
    await page.enter(page.input(), "NFVABC234");
    assert.equal(page.alert(), undefined);
    // The failure is this form's own: no other form shows it.
    await page.press(page.row("address"));
    assert.equal(page.alert(), undefined);
  });
});

test("a successful code shows the referrer and the toast, and keeps the people invited", async (t) => {
  const data = referrals({ invitees: [invitee("a")] });
  await withReferrals(t, { draft: CODE, data }, async (page) => {
    await page.submit();
    assert.ok(!page.input());
    assert.ok(page.text().includes("Người giới thiệu của bạnLan"));
    assert.ok(page.document.body.textContent.includes("Đã ghi nhận mã giới thiệu"));
    assert.equal(page.document.activeElement.textContent, "Người giới thiệu của bạn");
    await page.press(page.button("Lịch sử giới thiệu"));
    assert.equal(page.rows().length, 1);
  });
});

test("a double press sends one code, which cannot be changed meanwhile", async (t) => {
  const gate = deferred();
  await withReferrals(t, { draft: CODE, answer: () => gate.promise }, async (page) => {
    await page.submit(2);
    assert.deepEqual(page.codes, [CODE]);
    assert.equal(page.input().readOnly, true);
    assert.equal(page.alert(), undefined);
    await page.act(async () => gate.resolve(linked));
    await page.settle();
    assert.ok(!page.input());
  });
});

test("a late answer never reaches the next customer", async (t) => {
  for (const settle of [(gate) => gate.resolve(linked), (gate) => gate.reject(Error("offline"))]) {
    const gate = deferred();
    const answer = (time) => (time === 1 ? gate.promise : linked);
    await withReferrals(t, { draft: CODE, answer }, async (page) => {
      await page.submit();
      await page.setAuth(signedIn("member-b"));
      await page.settle();
      assert.equal(page.input().value, "");
      await page.act(async () => settle(gate));
      await page.settle();
      assert.ok(page.input());
      assert.equal(page.alert(), undefined);
      assert.ok(!page.document.body.textContent.includes("Đã ghi nhận mã giới thiệu"));
      await page.enter(page.input(), CODE);
      await page.submit();
      assert.ok(!page.input());
    });
  }
});

test("copying the code tells how it went", async (t) => {
  await withReferrals(t, {}, async (page) => {
    await page.press(page.button("Sao chép"));
    assert.deepEqual(page.copied, ["ABCDEF2345"]);
    assert.ok(page.document.body.textContent.includes("Đã sao chép"));
  });
  await withReferrals(t, { clipboard: false }, async (page) => {
    await page.press(page.button("Sao chép"));
    assert.ok(page.document.body.textContent.includes("Không thể sao chép. Vui lòng thử lại."));
  });
});

const LINK = "https://example.test/share/ref/ABCDEF2345?locale=vi";

test("the share dialog has the link, the message and the three platforms", async (t) => {
  // A computer may have a share sheet too; it still gets the platforms.
  await withReferrals(t, { share: async () => {} }, async (page) => {
    await page.openShare();
    assert.equal(page.dialog().querySelector("h2").textContent, "Chia sẻ liên kết giới thiệu");
    const link = page.dialog().querySelector("input");
    assert.deepEqual([link.value, link.readOnly], [LINK, true]);
    assert.ok(page.dialog().querySelector("textarea").value.endsWith(LINK));
    assert.ok(!page.inDialog("Chia sẻ qua ứng dụng"));
    const facebook = page.inDialog("Chia sẻ trên Facebook");
    assert.equal(new URL(facebook.href).searchParams.get("u"), LINK);
    assert.deepEqual([facebook.target, facebook.rel], ["_blank", "noopener noreferrer"]);
    assert.ok(page.inDialog("Chia sẻ qua WhatsApp"));
    assert.ok(page.inDialog("Chia sẻ qua email").href.startsWith("mailto:"));
    await page.press(page.inDialog("Sao chép liên kết"));
    assert.deepEqual(page.copied, [LINK]);
    await page.escape();
    assert.ok(!page.dialog());
    assert.ok(page.hasFocus(page.button("Chia sẻ")));
  });
});

test("an edited message still carries the link, and starts over the next time", async (t) => {
  await withReferrals(t, {}, async (page) => {
    await page.openShare();
    await page.enter(page.dialog().querySelector("textarea"), "Chào Lan");
    const wanted = `Chào Lan\n${LINK}`;
    await page.press(page.inDialog("Sao chép tin nhắn"));
    assert.deepEqual(page.copied, [wanted]);
    const whatsapp = new URL(page.inDialog("Chia sẻ qua WhatsApp").href);
    assert.equal(whatsapp.searchParams.get("text"), wanted);
    await page.escape();
    await page.openShare();
    assert.ok(page.dialog().querySelector("textarea").value.length > wanted.length);
  });
});

test("a refused copy of the link is told", async (t) => {
  await withReferrals(t, { clipboard: false }, async (page) => {
    await page.openShare();
    await page.press(page.inDialog("Sao chép liên kết"));
    assert.ok(page.document.body.textContent.includes("Không thể sao chép liên kết giới thiệu."));
  });
});

test("a phone shares through its own sheet; cancelling says nothing", async (t) => {
  const failed = "Không thể mở tùy chọn chia sẻ.";
  for (const query of ["(max-width: 767px)", "(pointer: coarse)"]) {
    const sent = [];
    const answers = [];
    const share = (value) => {
      sent.push(value);
      answers.push(deferred());
      return answers.at(-1).promise;
    };
    await withReferrals(t, { media: [query], share }, async (page) => {
      const press = () => page.press(page.inDialog("Chia sẻ qua ứng dụng"));
      const shownFailure = () => page.document.body.textContent.includes(failed);
      await page.openShare();
      assert.ok(!page.inDialog("Chia sẻ trên Facebook"));
      await press();
      await press();
      assert.equal(sent.length, 1);
      assert.ok(sent[0].text.endsWith(LINK));
      await page.act(async () =>
        answers[0].reject(Object.assign(Error("cancelled"), { name: "AbortError" })),
      );
      assert.equal(shownFailure(), false);
      await press();
      await page.act(async () => answers[1].reject(Error("broken")));
      assert.equal(shownFailure(), true);
    });
  }
});

test("a phone without a share sheet still gets the platforms", async (t) => {
  await withReferrals(t, { media: ["(max-width: 767px)"] }, async (page) => {
    await page.openShare();
    assert.ok(page.inDialog("Chia sẻ trên Facebook"));
  });
});

test("turning the phone keeps the open sheet, its message and the way back", async (t) => {
  await withReferrals(t, { media: ["(max-width: 767px)"] }, async (page) => {
    await page.openShare();
    const sheet = page.dialog();
    await page.enter(sheet.querySelector("textarea"), "Chào Lan");
    await page.setMedia([]);
    assert.ok(page.dialog() === sheet);
    assert.equal(sheet.querySelector("textarea").value, "Chào Lan");
    await page.escape();
    assert.ok(!page.dialog());
    assert.ok(page.hasFocus(page.button("Chia sẻ")));
    await page.openShare();
    assert.ok(page.dialog().closest(".mantine-Modal-root"));
  });
});

test("the share dialog does not come back after the session is read again", async (t) => {
  await withReferrals(t, {}, async (page) => {
    await page.openShare();
    await page.setAuth(signedIn());
    await page.closed();
    assert.ok(page.button("Chia sẻ"));
    assert.ok(!page.dialog());
  });
});

test("the share dialog does not come back with its tab", async (t) => {
  await withReferrals(t, {}, async (page) => {
    await page.openShare();
    await page.press(page.row("rewards"));
    await page.closed();
    assert.ok(!page.dialog());
    await page.press(page.row("referrals"));
    await page.closed();
    assert.ok(!page.dialog());
  });
});

test("history counts everyone invited and loads the rest by itself", async (t) => {
  const data = referrals({ invitees: [invitee("a")], next: "2", invitedCount: 1200 });
  const service = {
    getReferralsPage: async () => ({ items: [invitee("b")], nextCursor: null, total: 2 }),
  };
  await withReferrals(t, { data, service }, async (page) => {
    await page.press(page.button("Lịch sử giới thiệu"));
    await page.settle();
    assert.equal(page.window.location.search, "?tab=referrals&view=history");
    assert.ok(page.hasFocus(page.title()));
    assert.equal(page.count(), "Số người được mời1.200");
    assert.deepEqual(page.rows(), [
      ["Bạn a", "01/12/2026", "Đã ghi nhận"],
      ["Bạn b", "01/12/2026", "Đã ghi nhận"],
    ]);
    await page.browserBack();
    assert.equal(page.window.location.search, "?tab=referrals");
    assert.ok(page.hasFocus(page.button("Lịch sử giới thiệu")));
  });
});

test("history without anyone, loading and failed", async (t) => {
  const search = "?tab=referrals&view=history";
  await withReferrals(t, { search }, async (page) => {
    assert.equal(page.count(), "Số người được mời0");
    assert.equal(page.state().dataset.state, "empty");
    assert.ok(page.state().textContent.includes("Chưa có người được giới thiệu"));
  });
  const gate = deferred();
  const service = { getReferrals: () => gate.promise };
  await withReferrals(t, { search, service }, async (page) => {
    assert.equal(page.state().dataset.state, "loading");
    await page.act(async () => gate.reject(Error("offline")));
    await page.settle();
    assert.equal(page.state().dataset.state, "error");
    assert.equal(page.title().textContent, "Lịch sử giới thiệu");
  });
});
