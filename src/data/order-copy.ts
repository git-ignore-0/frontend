// The order list of the account (Figma Orders · List 160:4909).
import { PHONE_ERROR_COPY } from "@/data/phone-copy";
import type { Locale } from "@/types";
import type { BankTransferPanelProps } from "@/ui/commerce/checkout/BankTransferPanel";
import type { OrderLookupFormProps } from "@/ui/commerce/order/OrderLookupForm";

type OrderCopy = {
  filterLabel: string;
  allStatuses: string;
  loading: string;
  errorTitle: string;
  staleTitle: string;
  staleBody: string;
  upgradeTitle: string;
  emptyTitle: string;
  emptyBody: string;
  noMatchTitle: string;
  noMatchBody: string;
  /** `{date}` is replaced. */
  placed: string;
  delivery: string;
  adminCreated: string;
  /** `{count}` is replaced. */
  moreProduct: string;
  moreProducts: string;
};

export const ORDER_COPY: Record<Locale, OrderCopy> = {
  vi: {
    filterLabel: "Lọc theo trạng thái",
    allStatuses: "Tất cả trạng thái",
    loading: "Đang tải đơn hàng…",
    errorTitle: "Không thể tải đơn hàng",
    staleTitle: "Chưa cập nhật được đơn hàng",
    staleBody: "Đang hiển thị dữ liệu lần tải trước.",
    upgradeTitle: "Trang đã có bản mới",
    emptyTitle: "Chưa có đơn hàng",
    emptyBody: "Đơn hàng của bạn sẽ hiển thị tại đây.",
    noMatchTitle: "Không có đơn nào ở trạng thái này",
    noMatchBody: "Chọn trạng thái khác để xem các đơn còn lại.",
    placed: "Đặt ngày {date}",
    delivery: "Ngày giao hàng: {date}",
    adminCreated: "Admin tạo",
    moreProduct: "+{count} sản phẩm khác",
    moreProducts: "+{count} sản phẩm khác",
  },
  en: {
    filterLabel: "Filter by status",
    allStatuses: "All statuses",
    loading: "Loading orders…",
    errorTitle: "Orders could not be loaded",
    staleTitle: "Orders could not be refreshed",
    staleBody: "Showing the previously loaded data.",
    upgradeTitle: "The site has been updated",
    emptyTitle: "No orders yet",
    emptyBody: "Your orders will appear here.",
    noMatchTitle: "No orders with this status",
    noMatchBody: "Choose another status to see your other orders.",
    placed: "Placed on {date}",
    delivery: "Delivery date: {date}",
    adminCreated: "Created by admin",
    moreProduct: "+{count} more product",
    moreProducts: "+{count} more products",
  },
};

type OrderDetailCopy = {
  title: string;
  /** `{code}` is replaced. */
  titleWithCode: string;
  placed: string;
  loading: string;
  errorTitle: string;
  errorBody: string;
  sessionErrorTitle: string;
  unavailableTitle: string;
  unavailableBody: string;
  retry: string;
  copyCode: string;
  copiedCode: string;
  copyFailed: string;
  delivery: string;
  deliveryDate: string;
  note: string;
  products: string;
  /** `{from}` and `{to}` are replaced. */
  adjusted: string;
  /** Before the quantities are set, while the store may still change them. */
  adjusting: string;
  /** `{quantity}` is replaced. */
  ordered: string;
  /** `{points}` is replaced. */
  csaPoints: string;
  timeline: string;
  contact: string;
  viewRound: string;
  chooseAgain: string;
  chooseAgainBy: string;
  summary: string;
  paymentMethod: string;
  /** The card of a return request. */
  returned: string;
  returnReason: string;
  returnSent: string;
  returnDeclined: string;
  returnContact: string;
  returnRefused: string;
  /** `{accepted}` and `{requested}` are replaced. */
  returnPart: string;
  moneyRefunded: string;
  xuReceived: string;
  xuUsed: string;
  xuGivenBack: string;
  amountDue: string;
  /** The same once the goods are delivered. */
  amountLeft: string;
  seeXu: string;
  /** On a delivered order that is not paid yet. */
  returnLater: string;
  transfer: BankTransferPanelProps["labels"];
  cancel: string;
  cancelTitle: string;
  /** `{code}` is replaced. */
  cancelBody: string;
  keep: string;
  close: string;
  buyAgain: string;
  chooseInStore: string;
  actionFailed: string;
  actionUnknown: string;
  orderChanged: string;
  backToStore: string;
  lookUpAnother: string;
};

/** One order (Figma Orders · Detail 162:5519, Share 230:8501, Lookup 230:8502). */
export const ORDER_DETAIL_COPY: Record<Locale, OrderDetailCopy> = {
  vi: {
    title: "Đơn hàng",
    titleWithCode: "Đơn {code}",
    placed: "Đặt hàng thành công",
    loading: "Đang tải đơn hàng…",
    errorTitle: "Không thể tải đơn hàng",
    errorBody: "Vui lòng kiểm tra kết nối và thử lại.",
    sessionErrorTitle: "Không thể kiểm tra phiên đăng nhập",
    unavailableTitle: "Không thể mở đơn hàng",
    unavailableBody: "Liên kết chia sẻ không hợp lệ hoặc không còn khả dụng.",
    retry: "Thử lại",
    copyCode: "Sao chép mã đơn hàng",
    copiedCode: "Đã sao chép mã đơn hàng",
    copyFailed: "Không thể sao chép. Vui lòng thử lại.",
    delivery: "Giao hàng",
    deliveryDate: "Ngày giao dự kiến",
    note: "Ghi chú đơn hàng",
    products: "Sản phẩm",
    adjusted: "Đã chốt số lượng · {from} → {to}",
    adjusting: "Cửa hàng đã điều chỉnh đơn · {from} → {to}",
    ordered: "Lúc đặt: {quantity}",
    csaPoints: "Dùng {points} điểm CSA",
    timeline: "Các mốc thời gian",
    contact: "Nếu cần thay đổi sau khi gửi đơn, hãy liên hệ cửa hàng",
    viewRound: "Xem đợt CSA",
    chooseAgain: "Chọn lại",
    chooseAgainBy: "Hạn chọn lại",
    summary: "Tổng kết đơn hàng",
    paymentMethod: "Hình thức thanh toán",
    returned: "Trả hàng",
    returnReason: "Lý do",
    returnSent: "Gửi lúc",
    returnDeclined: "Lý do từ shop",
    returnContact: "Cần trao đổi thêm, hãy liên hệ shop",
    returnRefused: "Không nhận trả",
    returnPart: "{accepted} trong {requested}",
    moneyRefunded: "Tiền đã hoàn",
    xuReceived: "Xu đã nhận",
    xuUsed: "Đã dùng xu",
    xuGivenBack: "Xu đã trả lại",
    amountDue: "Cần trả khi nhận hàng",
    amountLeft: "Còn phải trả",
    seeXu: "Xem Xu của tôi",
    returnLater: "Bạn có thể báo món bị lỗi sau khi shop xác nhận đã nhận tiền.",
    transfer: {
      title: "Thông tin chuyển khoản",
      unavailable: "QR chưa khả dụng",
      qrAlt: "Mã VietQR thanh toán đơn hàng",
      qrPlaceholder: "VietQR",
      bank: "Ngân hàng",
      accountNumber: "Số tài khoản",
      accountName: "Chủ tài khoản",
      transferNote: "Nội dung",
      amount: "Số tiền",
      copyAccountNumber: "Sao chép số tài khoản",
      copiedAccountNumber: "Đã sao chép số tài khoản",
      copyTransferNote: "Sao chép nội dung",
      copiedTransferNote: "Đã sao chép nội dung",
    },
    cancel: "Hủy đơn",
    cancelTitle: "Hủy đơn hàng này?",
    cancelBody: "Đơn {code} sẽ bị hủy và không thể khôi phục.",
    keep: "Giữ đơn",
    close: "Đóng",
    buyAgain: "Mua lại",
    chooseInStore: "Chọn lại ở Cửa hàng",
    actionFailed: "Chưa thực hiện được. Vui lòng thử lại.",
    actionUnknown: "Kết quả thao tác chưa rõ. Thử lại để kiểm tra yêu cầu trước đó.",
    orderChanged: "Đơn hàng vừa có thay đổi. Vui lòng xem lại thông tin bên trên.",
    backToStore: "Cửa hàng",
    lookUpAnother: "Tra cứu đơn hàng khác",
  },
  en: {
    title: "Order",
    titleWithCode: "Order {code}",
    placed: "Order placed",
    loading: "Loading order…",
    errorTitle: "Order could not be loaded",
    errorBody: "Check your connection and try again.",
    sessionErrorTitle: "Could not verify your session",
    unavailableTitle: "Order unavailable",
    unavailableBody: "This share link is invalid or no longer available.",
    retry: "Try again",
    copyCode: "Copy order code",
    copiedCode: "Order code copied",
    copyFailed: "Could not copy. Please try again.",
    delivery: "Delivery",
    deliveryDate: "Expected delivery date",
    note: "Order note",
    products: "Products",
    adjusted: "Quantities set · {from} → {to}",
    adjusting: "Adjusted by the store · {from} → {to}",
    ordered: "As ordered: {quantity}",
    csaPoints: "Uses {points} CSA points",
    timeline: "Order timeline",
    contact: "If you need a change after submitting, contact the store",
    viewRound: "View CSA round",
    chooseAgain: "Choose again",
    chooseAgainBy: "Choose again by",
    summary: "Order summary",
    paymentMethod: "Payment method",
    returned: "Return",
    returnReason: "Reason",
    returnSent: "Sent",
    returnDeclined: "Reason from the shop",
    returnContact: "To talk about it, contact the shop",
    returnRefused: "Not accepted",
    returnPart: "{accepted} of {requested}",
    moneyRefunded: "Money refunded",
    xuReceived: "Xu received",
    xuUsed: "Xu used",
    xuGivenBack: "Xu given back",
    amountDue: "To pay on delivery",
    amountLeft: "Left to pay",
    seeXu: "See My xu",
    returnLater: "You can report a faulty product once the shop has confirmed your payment.",
    transfer: {
      title: "Transfer details",
      unavailable: "QR unavailable",
      qrAlt: "VietQR payment code for the order",
      qrPlaceholder: "VietQR",
      bank: "Bank",
      accountNumber: "Account number",
      accountName: "Account holder",
      transferNote: "Content",
      amount: "Amount",
      copyAccountNumber: "Copy account number",
      copiedAccountNumber: "Account number copied",
      copyTransferNote: "Copy transfer content",
      copiedTransferNote: "Transfer content copied",
    },
    cancel: "Cancel order",
    cancelTitle: "Cancel this order?",
    cancelBody: "Order {code} will be cancelled. This cannot be undone.",
    keep: "Keep order",
    close: "Close",
    buyAgain: "Buy again",
    chooseInStore: "Choose products in the Store",
    actionFailed: "That did not work. Please try again.",
    actionUnknown: "The action result is unknown. Retry to check the previous request.",
    orderChanged: "This order has just changed. Please check the details above.",
    backToStore: "Store",
    lookUpAnother: "Look up another order",
  },
};

export const RETURN_REQUEST_MAX_PHOTOS = 3;

type ReturnRequestCopy = {
  open: string;
  products: string;
  reason: string;
  images: string;
  addPhoto: string;
  removePhoto: string;
  submit: string;
  sent: string;
  close: string;
  missing: string;
  quantity: string;
  failed: string;
  image: string;
  closed: string;
  changed: string;
};

export const RETURN_REQUEST_COPY: Record<Locale, ReturnRequestCopy> = {
  vi: {
    open: "Yêu cầu trả hàng",
    products: "Món nào có vấn đề?",
    reason: "Lý do trả hàng",
    images: `Ảnh sản phẩm (1–${RETURN_REQUEST_MAX_PHOTOS} ảnh)`,
    addPhoto: "Thêm ảnh",
    removePhoto: "Bỏ ảnh",
    submit: "Gửi yêu cầu",
    sent: "Đã gửi yêu cầu trả hàng",
    close: "Đóng",
    missing: `Chọn món, nhập lý do và chọn từ 1 đến ${RETURN_REQUEST_MAX_PHOTOS} ảnh.`,
    quantity: "Kiểm tra lại số lượng trả.",
    failed: "Chưa gửi được yêu cầu. Vui lòng thử lại.",
    image: "Ảnh không dùng được. Chọn ảnh JPEG, PNG hoặc WebP, mỗi ảnh tối đa 8 MB.",
    closed: "Đã quá 48 giờ kể từ khi đơn hoàn thành.",
    changed: "Đơn hàng đã thay đổi.",
  },
  en: {
    open: "Request a return",
    products: "Which products have a problem?",
    reason: "Reason for the return",
    images: `Product photos (1–${RETURN_REQUEST_MAX_PHOTOS})`,
    addPhoto: "Add photo",
    removePhoto: "Remove photo",
    submit: "Send request",
    sent: "Return request sent",
    close: "Close",
    missing: `Choose a product, enter a reason and choose 1 to ${RETURN_REQUEST_MAX_PHOTOS} photos.`,
    quantity: "Check the quantity to return.",
    failed: "The request was not sent. Please try again.",
    image: "A photo cannot be used. Choose JPEG, PNG or WebP files of up to 8 MB each.",
    closed: "More than 48 hours have passed since the order was completed.",
    changed: "The order has changed.",
  },
};

type OrderLookupCopy = {
  guestTitle: string;
  guestBody: string;
  signIn: string;
  register: string;
  title: string;
  body: string;
  form: OrderLookupFormProps["labels"];
  failed: string;
  notFound: string;
  limited: string;
  session: string;
};

/** The page of a visitor without an account (Figma 230:8502). */
export const ORDER_LOOKUP_COPY: Record<Locale, OrderLookupCopy> = {
  vi: {
    guestTitle: "Bạn đang sử dụng chế độ khách",
    guestBody:
      "Bạn có thể tra cứu đơn hàng đã đặt ở chế độ khách bên dưới. Đăng nhập để mua CSA và quản lý gói của bạn.",
    signIn: "Đăng nhập",
    register: "Đăng ký",
    title: "Kiểm tra đơn hàng",
    body: "Nhập mã đơn và số điện thoại đã dùng khi đặt. Không cần đăng nhập.",
    form: {
      reference: "Mã đơn",
      phone: "Số điện thoại",
      phonePlaceholder: "0912345678",
      phoneErrors: PHONE_ERROR_COPY.vi,
      submit: "Tra cứu",
      submitting: "Đang xử lý…",
    },
    failed: "Không thể tải đơn hàng",
    notFound: "Không tìm thấy đơn hàng với thông tin này.",
    limited: "Bạn đã thử quá nhiều lần. Vui lòng chờ rồi thử lại.",
    session: "Phiên tra cứu đã hết hạn. Hãy nhập lại mã đơn và số điện thoại.",
  },
  en: {
    guestTitle: "You are browsing as a guest",
    guestBody:
      "You can look up orders placed as a guest below. Sign in to purchase CSA and manage your plan.",
    signIn: "Sign in",
    register: "Register",
    title: "Check an order",
    body: "Enter the order code and the phone number used at checkout. No sign-in needed.",
    form: {
      reference: "Order code",
      phone: "Phone number",
      phonePlaceholder: "0912345678",
      phoneErrors: PHONE_ERROR_COPY.en,
      submit: "Look up",
      submitting: "Processing…",
    },
    failed: "Orders could not be loaded",
    notFound: "No order was found with this information.",
    limited: "Too many attempts. Wait before trying again.",
    session: "The lookup session expired. Enter the order code and phone number again.",
  },
};
