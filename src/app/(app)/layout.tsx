import { requireUser } from "@/lib/auth";
import { canAdministerCurrentHome } from "@/lib/access";
import { NavLinks } from "@/components/nav-links";
import { BottomNav } from "@/components/bottom-nav";
import { SectionTabs } from "@/components/section-tabs";
import { PageTransition } from "@/components/page-transition";
import { BackButton } from "@/components/back-button";
import { ScrollBars } from "@/components/scroll-bars";
import { HomeLink, HomeMenu, ProfileLink, type HomeMenuInfo } from "@/components/home-menu";
import { OfflineSupport } from "@/components/offline-support";
import { ResumeCooking } from "@/components/resume-cooking";
import { KitchenProvider, KitchenTimers } from "@/components/kitchen";
import { ModulesProvider } from "@/components/modules-provider";
import { LanguageProvider } from "@/components/language-provider";
import { SnackbarProvider } from "@/components/snackbar";
import { SEASON_MARK, seasonOn } from "@/lib/season";
import { todayInZone } from "@/lib/time";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  // Admin is the installation, not a household: the list of every home and how the
  // deployment itself is doing. Running a home is administered from that home's own
  // Settings, in the side menu, and so is Admin — offered there only to the
  // one person the whole installation is for.
  const showAdmin = user.role === "SUPER_ADMIN";

  // One side menu, opened from the tab bar on a phone and from the header on a desktop.
  const menu: HomeMenuInfo = {
    homes: user.homes,
    currentId: user.homeId,
    label: user.homeName ?? "HomeHub",
    userName: user.name,
    canAdminister: canAdministerCurrentHome(user),
    showAdmin,
  };

  return (
    <LanguageProvider language={user.homeLanguage}>
      <ModulesProvider modules={user.modules}>
      <SnackbarProvider>
        {/* Above every page, because a timer on the hob does not stop for a change of
            screen — see `components/kitchen.tsx`. */}
        <KitchenProvider>
          <div className="min-h-screen overflow-x-clip">
            {/* Asked for on every page rather than when notifications are turned on: what
                keeps a list readable in a shop has to be installed before the signal goes. */}
            <OfflineSupport language={user.homeLanguage} />
            <ResumeCooking />

            {/* Tinted in the home's own colour, which is the point of the colour: the band
                across the top of every screen is the one thing always in view. */}
            {/* The band starts at the very top of the screen, not below the clock: the page
                is laid out under the phone's bars (`viewportFit` in the root layout), so the
                header pads itself past the top inset and paints the strip above its own row.
                Without that padding the name and the back arrow sit under the clock. */}
            <header className="app-topbar sticky top-0 z-30 border-b border-[var(--accent-line)] bg-[var(--band)] pt-[env(safe-area-inset-top)]">
              <div className="mx-auto flex max-w-5xl items-center gap-x-6 py-3 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))]">
                <div className="flex min-w-0 items-center">
                  <BackButton />
                  {/* The household's own picture and name, not the product's: everyone here
                      knows what the app is, and somebody between homes is told which one they
                      are in. Pressing it goes to the dashboard, as a logo does; everything
                      else about this home is in the side menu. */}
                  <HomeLink label={user.homeName ?? "HomeHub"} photoId={user.homePhotoId} />
                  {/* Outside the link so its accessible name stays the home's own, and only
                      where the household switched the season on. */}
                  {user.homeSeasonal && (
                    <span aria-hidden="true" className="animate-season-in ml-1.5 shrink-0 text-lg leading-none">
                      {SEASON_MARK[seasonOn(todayInZone())]}
                    </span>
                  )}
                </div>
                <NavLinks />
                <div className="ml-auto flex items-center gap-3 text-sm">
                  {/* Just the person: the home is named at the other end of the bar. */}
                  <span className="hidden text-slate-500 sm:inline">{user.name}</span>
                  <ProfileLink photoId={user.photoId} />
                  <HomeMenu info={menu} />
                </div>
              </div>
            </header>

            {/* The tab bar is as tall as it was plus whatever the phone's gesture bar takes,
                so what clears it has to be too — a fixed 7rem leaves the last card under the
                tabs on a phone that reserves anything at the bottom. */}
            <main className="mx-auto max-w-5xl pt-8 pb-[calc(7rem+env(safe-area-inset-bottom))] pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] md:pb-10">
              <SectionTabs />
              <PageTransition>{children}</PageTransition>
            </main>

            <KitchenTimers />
            <BottomNav pins={user.navPins} home={menu} />
            <ScrollBars />
          </div>
        </KitchenProvider>
      </SnackbarProvider>
      </ModulesProvider>
    </LanguageProvider>
  );
}
