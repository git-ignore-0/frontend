export type AccountQueryPolicy = "none" | "page" | "localized" | "localized-page" | "administrative-wards" | "tracker-pdf";

export type AccountUpstreamTarget = {
  path: string;
  session: "none" | "optional" | "required";
  query: AccountQueryPolicy;
  trackerCookie?: boolean;
};

export function accountUpstreamTarget(
  path: string[],
  method: "GET" | "POST" | "PUT",
): AccountUpstreamTarget | null {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (path.length === 1 && path[0] === "csa-rounds" && method === "GET") {
    return {path:"/api/v1/csa-rounds",session:"required",query:"page"};
  }
  if (path.length === 2 && path[0] === "csa-rounds" && uuid.test(path[1]) && method === "GET") {
    return {path:`/api/v1/csa-rounds/${path[1]}`,session:"required",query:"none"};
  }
  if (path.length === 3 && path[0] === "csa-rounds" && uuid.test(path[1])) {
    if (path[2] === "selection" && (method === "GET" || method === "PUT")) {
      return {path:`/api/v1/csa-rounds/${path[1]}/selection`,session:"required",query:"none"};
    }
    if (path[2] === "products" && method === "GET") {
      return {path:`/api/v1/csa-rounds/${path[1]}/products`,session:"required",query:"localized"};
    }
  }
  if (path.length === 3 && path[0] === "csa-selections" && uuid.test(path[1]) && path[2] === "confirm" && method === "POST") {
    return {path:`/api/v1/csa-selections/${path[1]}/confirm`,session:"required",query:"none"};
  }
  if (path.length === 3 && path[0] === "memberships" && uuid.test(path[1]) && path[2] === "contract" && method === "GET") {
    return {path:`/api/v1/memberships/${path[1]}/contract`,session:"required",query:"none"};
  }
  if (path.length === 4 && path[0] === "memberships" && uuid.test(path[1]) && path[2] === "contract" && path[3] === "pdf" && method === "GET") {
    return {path:`/api/v1/memberships/${path[1]}/contract/pdf`,session:"required",query:"localized"};
  }
  if(path.length===2&&path[0]==="csa-contract-tracker"&&path[1]==="lookup"&&method==="POST"){
    return {path:"/api/v1/public/csa-contract-tracker/lookup",session:"none",query:"none",trackerCookie:true};
  }
  if(path.length===2&&path[0]==="csa-contract-tracker"&&path[1]==="contract"&&method==="GET"){
    return {path:"/api/v1/public/csa-contract-tracker/contract",session:"none",query:"none",trackerCookie:true};
  }
  if(path.length===3&&path[0]==="csa-contract-tracker"&&path[1]==="contract"&&path[2]==="pdf"&&method==="GET"){
    return {path:"/api/v1/public/csa-contract-tracker/contract/pdf",session:"none",query:"tracker-pdf",trackerCookie:true};
  }
  if(path.length===2&&path[0]==="csa-purchase-requests"&&/^[a-z0-9-]{1,20}$/i.test(path[1])&&method==="GET"){
    return {path:`/api/v1/csa-purchase-requests/${path[1]}`,session:"required",query:"none"};
  }
  if(path.length===3&&path[0]==="csa-purchase-requests"&&/^[a-z0-9-]{1,20}$/i.test(path[1])&&path[2]==="cancel"&&method==="POST"){
    return {path:`/api/v1/csa-purchase-requests/${path[1]}/cancel`,session:"required",query:"none"};
  }
  if(path.length===3&&path[0]==="csa-purchase-requests"&&uuid.test(path[1])&&path[2]==="confirm-payment"&&method==="POST"){
    return {path:`/api/v1/public/csa-purchase-requests/${path[1]}/confirm-payment`,session:"required",query:"none"};
  }
  if (path.length !== 1) return null;
  if (path[0] === "csa-overview" && method === "GET") {
    return {path:"/api/v1/memberships/overview",session:"required",query:"localized"};
  }
  if (path[0] === "csa-quota" && method === "GET") {
    return {path:"/api/v1/memberships/quota",session:"required",query:"localized"};
  }
  if (path[0] === "csa-usage" && method === "GET") {
    return {path:"/api/v1/memberships/usage",session:"required",query:"localized-page"};
  }
  if (path[0] === "csa-voucher-preview" && method === "POST") {
    return {path:"/api/v1/csa-voucher-preview",session:"required",query:"none"};
  }
  if (path[0] === "csa-purchase-requests" && method === "GET") {
    return {path:"/api/v1/csa-purchase-requests",session:"required",query:"page"};
  }
  if (path[0] === "csa-purchase-requests" && method === "POST") {
    return {path:"/api/v1/public/csa-purchase-requests",session:"required",query:"none"};
  }
  if (path[0] === "administrative-provinces" && method === "GET") {
    return {path:"/api/v1/administrative-units/provinces",session:"none",query:"none"};
  }
  if (path[0] === "administrative-wards" && method === "GET") {
    return {path:"/api/v1/administrative-units/wards",session:"none",query:"administrative-wards"};
  }
  if (path[0] === "shipping-areas" && method === "GET") {
    return {path:"/api/v1/public/shipping-areas",session:"none",query:"localized"};
  }
  if (path[0] === "shipping-address" && (method === "GET" || method === "PUT")) {
    return {path:"/api/v1/shipping-address",session:"required",query:"none"};
  }
  if (path[0] === "rewards" && method === "GET") {
    return {
      path: "/api/v1/public/rewards",
      session: "none",
      query: "localized-page",
    };
  }
  if (path[0] === "account" && method === "GET") {
    return {
      path: "/api/v1/referrals/account",
      session: "required",
      query: "none",
    };
  }
  if (path[0] === "coins" && method === "GET") {
    return { path: "/api/v1/coins", session: "required", query: "page" };
  }
  if (path[0] === "points" && method === "GET") {
    return {
      path: "/api/v1/referrals/points",
      session: "required",
      query: "page",
    };
  }
  if (path[0] === "redemptions" && method === "GET") {
    return {
      path: "/api/v1/referrals/redemptions",
      session: "required",
      query: "localized-page",
    };
  }
  if (path[0] === "redemptions" && method === "POST") {
    return {
      path: "/api/v1/referrals/redemptions",
      session: "required",
      query: "none",
    };
  }
  if (path[0] === "invited-users" && method === "GET") {
    return {
      path: "/api/v1/referrals/invited-users",
      session: "required",
      query: "page",
    };
  }
  if (path[0] === "submit-code" && method === "POST") {
    return {
      path: "/api/v1/referrals/submit-code",
      session: "required",
      query: "none",
    };
  }
  return null;
}

export function accountQueryAllowed(url: URL, policy: AccountQueryPolicy): boolean {
  const keys = [...url.searchParams.keys()];
  if(policy==="administrative-wards"){
    const provinces=url.searchParams.getAll("province");
    return keys.every(key=>key==="province")&&provinces.length===1&&/^\d+$/.test(provinces[0]);
  }
  if(policy==="tracker-pdf"){
    const locales=url.searchParams.getAll("locale"),versions=url.searchParams.getAll("version_id");
    return keys.every(key=>key==="locale"||key==="version_id")&&locales.length===1&&(locales[0]==="vi"||locales[0]==="en")&&versions.length<=1&&(versions.length===0||/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(versions[0]));
  }
  const allowed = policy === "localized-page" ? ["locale", "page"] : policy === "localized" ? ["locale"] : policy === "page" ? ["page"] : [];
  if (keys.some((key) => !allowed.includes(key))) return false;
  if (url.searchParams.getAll("page").length > 1 || url.searchParams.getAll("locale").length > 1) return false;
  const page = url.searchParams.get("page");
  if (page !== null && !/^[1-9]\d*$/.test(page)) return false;
  const locale = url.searchParams.get("locale");
  return locale === null || ((policy === "localized" || policy === "localized-page") && (locale === "vi" || locale === "en"));
}
