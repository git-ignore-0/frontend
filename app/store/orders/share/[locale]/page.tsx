import type {Metadata} from "next";
import {notFound} from "next/navigation";
import {SharedStoreOrderEntry} from "@/screens/store/SharedStoreOrderEntry";
import {NFVApp} from "../../../../NFVApp";

type Props = {params: Promise<{locale: string}>};

export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {locale} = await params;
  return {
    title: locale === "en" ? "Shared order" : "Đơn hàng chia sẻ",
    robots: {index: false, follow: false},
    referrer: "no-referrer",
  };
}

export default async function Page({params}: Props) {
  const {locale} = await params;
  if (locale !== "vi" && locale !== "en") notFound();

  return <NFVApp initialPage="order-share" initialLocale={locale}>
    <main className="main-content"><SharedStoreOrderEntry locale={locale}/></main>
  </NFVApp>;
}
