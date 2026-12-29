// The real app `Body` and AppShell with stand-ins for everything around them.
import { loadAppModule, mountUi, React } from "./load-ui-module.mjs";

const h = React.createElement;

/**
 * Mounts the real app `Body` and AppShell; screens, providers and shell adapters are stand-ins,
 * except the modules named in `real`. `mount` goes to `mountUi`.
 */
export async function withApp({ ui = {}, status = "guest", props, stubs, real = [], mount }, run) {
  const patches = [];
  // One state for every part that reads it: a part named in `real` may do so too.
  const readers = new Set();
  let state = {
    page: "home",
    locale: "vi",
    toast: "",
    toastTone: "success",
    giftIntent: null,
    ...ui,
  };
  const part =
    (id, tag = "i") =>
    () =>
      h(tag, { id });
  const pass = ({ children }) => children;
  const standIns = {
    "@/state/NFVContext": {
      NFVProvider: pass,
      useNFV: () => {
        const [, refresh] = React.useReducer((count) => count + 1, 0);
        React.useEffect(() => {
          readers.add(refresh);
          return () => readers.delete(refresh);
        }, []);
        return { ui: state, patch: (update) => patches.push(update) };
      },
    },
    "@/auth/AuthProvider": { AuthProvider: pass, useAuth: () => ({ status }) },
    "@/context/SiteSettingsContext": { SiteSettingsProvider: pass },
    "@/components/auth/AuthGate": { AuthGate: pass },
    "@/shell/SiteHeader": { SiteHeader: part("header", "header") },
    "@/shell/SiteFooter": { SiteFooter: part("footer", "footer") },
    "@/screens/home/HomePage": { HomePage: part("screen", "main") },
    "@/screens/about/AboutPage": {},
    "@/screens/workshops/WorkshopsPage": {},
    "@/screens/plants/PlantsPage": {},
    "@/screens/animals/AnimalsPage": {},
    "@/screens/tracker/TrackerPage": {},
    "@/screens/testimonials/TestimonialsPage": {},
    "@/screens/Store": {},
    "@/screens/CSAProgram": {},
    "@/screens/Account": {},
    "@/screens/Checkout": {},
    "@/screens/store/CartDrawer": { CartDrawer: part("cart") },
    "@/screens/testimonials/StoriesWidget": { StoriesWidget: part("stories") },
    "@/shell/ReferralButton": { ReferralButton: part("referral") },
    ...stubs,
  };
  for (const name of real) delete standIns[name];
  const { NFVClientApp } = loadAppModule("app/NFVClientApp.tsx", { stubs: standIns });
  const update = (change) => {
    state = { ...state, ...change };
    readers.forEach((refresh) => refresh());
  };
  await mountUi(
    h(NFVClientApp, props),
    (env) => run({ ...env, patches, update: (change) => env.act(async () => update(change)) }),
    mount,
  );
}
