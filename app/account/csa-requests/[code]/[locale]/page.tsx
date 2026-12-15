import {notFound} from 'next/navigation';
import {NFVApp} from '../../../../NFVApp';
import {CsaRequestPage} from '@/screens/account-csa/CsaRequestPage';
import type {Locale} from '@/types';
export const metadata={robots:{index:false,follow:false}};
export default async function Page({params}:{params:Promise<{code:string;locale:string}>}){
 const {code,locale}=await params;
 if(!/^[a-z0-9-]{1,20}$/i.test(code)||(locale!=='vi'&&locale!=='en'))notFound();
 return <NFVApp initialPage="csa-request" initialLocale={locale as Locale} initialAccountTab="csa"><CsaRequestPage requestCode={code} locale={locale as Locale}/></NFVApp>;
}
