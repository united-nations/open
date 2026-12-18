import {
  SiteFooter as UiSiteFooter,
  type FooterLabels,
} from "@un-eosg/ui/components/site-footer";
import { SiteFamily } from "@un-eosg/ui/components/site-family";
import { isRouteEnabled } from "@/lib/navigation";

const LABELS: FooterLabels = {
  home: "United Nations",
  donate: "Donate",
  socialNavigation: "United Nations social media",
  linksNavigation: "United Nations website",
  newTab: "opens in new tab",
  links: {
    siteIndex: "A-Z Site Index",
    contact: "Contact",
    copyright: "Copyright",
    faq: "FAQ",
    fraudAlert: "Fraud Alert",
    privacyNotice: "Privacy Notice",
    termsOfUse: "Terms of Use",
  },
};

// The UN-wide "FAQ" link stays; "Questions" is the portal's own FAQ.
const EXTRA_LINKS = isRouteEnabled("/about/faq")
  ? [
      {
        label: "Questions",
        href: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/about/faq/`,
      },
    ]
  : [];

const CONTAINER = "max-w-6xl px-6 md:px-12 lg:px-16";

export function SiteFooter() {
  return (
    <>
      {/* The four sister sites, directly above the un.org footer. */}
      <SiteFamily current="openUn" containerClassName={CONTAINER} />
      <UiSiteFooter
        locale="en"
        labels={LABELS}
        extraLinks={EXTRA_LINKS}
        containerClassName={CONTAINER}
      />
    </>
  );
}
