import {
  createEffect,
  createSignal,
  lazy,
  on,
  onMount,
  Show,
  Suspense,
} from "solid-js";
import {
  Router,
  Route,
  useLocation,
  useMatch,
  useNavigate,
  type RouteSectionProps,
} from "@solidjs/router";
import {
  detailPattern,
  detailRoute,
  homePath,
  indexRoute,
  routerBase,
  statsPattern,
  statsRoute,
} from "./router";
import { initStore } from "./initStore";
import { flushUrlMapOnExit, initImageUrlMap } from "./data/image";
import { Home } from "./routes/Home";
import { Sheet } from "./components/sheet/Sheet";
import { StatsSheet } from "./components/stats/StatsSheet";
import { SheetBodySkeleton } from "./components/sheet/SheetSkeleton";
import { BOX } from "./draw/layout";
import { DETAIL_PAD_X } from "./draw/layout";
import type { LockFilter } from "./model/statistics";
import { NotificationCenter } from "./components/ui/NotificationCenter";
import { tr } from "./i18n";
import { appSheetReady } from "./draw/appSheet";
import { loadError, setLoadError } from "./stores/listingsStore";
import { loadListingsAndDebuts } from "./stores/reload";
import { useRebelQuerySync } from "./hooks/useRebelQuerySync";
import { StorageWarning } from "./components/ui/StorageWarning";
import { Dialog } from "./components/ui/Dialog";
import { heldLast } from "./components/ui/overlay";
import { hasGalleryCache } from "./data/galleryCache";
import { OFFICIAL_CHILD_ROUTE, OFFICIAL_ROUTE } from "./official/routes";

const StatsLazy = lazy(() =>
  import("./routes/Stats").then((m) => ({ default: m.Stats })),
);
const DetailLazy = lazy(() =>
  import("./routes/Detail").then((m) => ({ default: m.Detail })),
);

const loadOfficial = () => import("./official/official");
const OfficialLayoutLazy = lazy(() =>
  loadOfficial().then((m) => ({ default: m.OfficialLayout })),
);
const OfficialHomeLazy = lazy(() =>
  loadOfficial().then((m) => ({ default: m.Home })),
);
const OfficialProductLazy = lazy(() =>
  loadOfficial().then((m) => ({ default: m.Product })),
);
const OfficialProductDetailLazy = lazy(() =>
  loadOfficial().then((m) => ({ default: m.ProductDetail })),
);
const OfficialProductSeriesLazy = lazy(() =>
  loadOfficial().then((m) => ({ default: m.ProductSeries })),
);
const OfficialStyleComparisonLazy = lazy(() =>
  loadOfficial().then((m) => ({ default: m.StyleComparison })),
);
const OfficialServiceLazy = lazy(() =>
  loadOfficial().then((m) => ({ default: m.Service })),
);
const OfficialAboutLazy = lazy(() =>
  loadOfficial().then((m) => ({ default: m.About })),
);
const OfficialGalleryLazy = lazy(() =>
  loadOfficial().then((m) => ({ default: m.Gallery })),
);
const OfficialTextLazy = lazy(() =>
  loadOfficial().then((m) => ({ default: m.Text })),
);

const basePath = routerBase;

const isOfficialPath = (pathname: string) =>
  pathname === `${basePath}/official` ||
  pathname.startsWith(`${basePath}/official/`);

const isGalleryLanding = (pathname: string) =>
  pathname === `${basePath}/` || pathname === basePath || pathname === "/";

const initialPath =
  typeof window === "undefined" ? "/" : window.location.pathname;
const initialLanding = isGalleryLanding(initialPath);

let galleryStoreStarted = false;

function startGalleryStore(): void {
  if (galleryStoreStarted) return;
  galleryStoreStarted = true;
  // The saved image URLs load first, so the listings that follow find the cache warm.
  initImageUrlMap().then(() => initStore());
  flushUrlMapOnExit();
}

function GalleryShell() {
  // The dialog still shows its text while it fades out.
  const heldError = heldLast(loadError);
  const navigate = useNavigate();
  const detailMatch = useMatch(() => detailPattern);
  const isDetailOpen = () => !!detailMatch();
  const statsMatch = useMatch(() => statsPattern);
  const isStatsOpen = () => !!statsMatch();
  // The lock filter lives here, not inside the screen, so the header and the charts share
  // one value and it survives opening and closing the sheet.
  const [mode, setMode] = createSignal<LockFilter>("all");
  const closeSheet = () => navigate(homePath(), { scroll: false });

  useRebelQuerySync();

  onMount(startGalleryStore);
  return (
    <>
      {/* Home stays mounted behind the sheets: the backdrop blurs the real list, and its
          scroll position is there when a sheet closes. */}
      <Home />
      <StatsSheet
        open={isStatsOpen}
        onDismiss={closeSheet}
        mode={mode}
        setMode={setMode}
      >
        {(dismiss) => (
          // The header waits for the chunk too, so the placeholder paints the ✕.
          <Suspense fallback={<SheetBodySkeleton onClose={dismiss} />}>
            <StatsLazy mode={mode} onClose={dismiss} />
          </Suspense>
        )}
      </StatsSheet>
      <Sheet open={isDetailOpen} onDismiss={closeSheet}>
        {(dismiss) => (
          <Suspense
            fallback={
              <SheetBodySkeleton
                onClose={dismiss}
                pad={BOX.sheet.bodyPad}
                padX={DETAIL_PAD_X}
              />
            }
          >
            <DetailLazy onClose={dismiss} />
          </Suspense>
        )}
      </Sheet>
      {/* The notification center's corner. It waits for the sheet with everything else: none of
          these utilities travel inside the document, so an early one would sit in the wrong corner
          until the sheet lands. */}
      <Show when={appSheetReady()}>
        <div
          class="fixed z-50 flex flex-col items-end gap-2 top-[calc(0.75rem+var(--safe-top))]
          right-[calc(1rem+var(--safe-right))]"
        >
          <NotificationCenter />
        </div>
        <StorageWarning />
        {/* What failed, and the way out of it. heldLast keeps the text up while this fades. */}
        <Dialog
          open={() => loadError() !== null}
          onClose={() => setLoadError(null)}
          title={heldError()?.title ?? ""}
          actions={[
            {
              label: tr("common.retry"),
              tone: "recommended",
              onPress: () => {
                setLoadError(null);
                loadListingsAndDebuts();
              },
            },
            {
              label: tr("common.ignore"),
              tone: "second",
              onPress: () => setLoadError(null),
            },
          ]}
        >
          <p>{heldError()?.line}</p>
        </Dialog>
      </Show>
    </>
  );
}

function Shell(props: RouteSectionProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const official = () => isOfficialPath(location.pathname);
  const [decided, setDecided] = createSignal(!initialLanding);
  const [redirecting, setRedirecting] = createSignal(false);

  onMount(() => {
    if (!initialLanding) return;
    void hasGalleryCache().then((hasCache) => {
      if (hasCache) {
        setDecided(true);
      } else {
        setRedirecting(true);
        navigate("/official", { replace: true });
      }
    });
  });

  createEffect(
    on([redirecting, official], ([redirecting, official]) => {
      if (redirecting && official) setDecided(true);
    }),
  );

  return (
    <Show when={decided()}>
      {official() ? props.children : <GalleryShell />}
    </Show>
  );
}

export default function App() {
  return (
    // the app puts its own row back, so the router keeps its saved positions to itself
    <Router root={Shell} base={routerBase} scrollRestoration={false}>
      <Route path={indexRoute} />
      <Route path={detailRoute} />
      <Route path={statsRoute} />
      <Route path={OFFICIAL_ROUTE.home} component={OfficialLayoutLazy}>
        <Route path={OFFICIAL_CHILD_ROUTE.home} component={OfficialHomeLazy} />
        <Route
          path={OFFICIAL_CHILD_ROUTE.product}
          component={OfficialProductLazy}
        />
        <Route
          path={OFFICIAL_CHILD_ROUTE.productDetail}
          component={OfficialProductDetailLazy}
        />
        <Route
          path={OFFICIAL_CHILD_ROUTE.productSeries}
          component={OfficialProductSeriesLazy}
        />
        <Route
          path={OFFICIAL_CHILD_ROUTE.styleComparison}
          component={OfficialStyleComparisonLazy}
        />
        <Route
          path={OFFICIAL_CHILD_ROUTE.service}
          component={OfficialServiceLazy}
        />
        <Route
          path={OFFICIAL_CHILD_ROUTE.about}
          component={OfficialAboutLazy}
        />
        <Route
          path={OFFICIAL_CHILD_ROUTE.gallery}
          component={OfficialGalleryLazy}
        />
        <Route path={OFFICIAL_CHILD_ROUTE.text} component={OfficialTextLazy} />
      </Route>
    </Router>
  );
}
