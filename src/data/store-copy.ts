import type {Locale} from "@/types";

export const STORE_COPY:Record<Locale,Record<string,string>>={
 vi:{
  csaOnly:"Chỉ CSA",
  addToCart:"Thêm vào giỏ",outOfStock:"Hết hàng",insufficientStock:"Không đủ hàng",unavailable:"Ngừng bán",
  saleModeChanged:"Phương thức bán đã thay đổi. Vui lòng xóa sản phẩm và chọn lại.",
  weight:"Khối lượng",weightTooLow:"Tối thiểu {min}",
  weightInvalid:"Nhập khối lượng bằng kg, tối đa 3 chữ số thập phân.",
  weightRange:"Tối thiểu {min} · Tối đa {max}",weightBelowMinimum:"Không đủ mức mua tối thiểu ({min})",
  weightReduce:"Bạn chọn {quantity}. Hiện có thể đặt tối đa {max}.",
  amountOutOfRange:"Đơn vượt giới hạn số tiền. Vui lòng giảm số lượng.",
  weightDisabled:"Cửa hàng tạm ngừng nhận đơn bán theo cân.",
  contractUpgrade:"Vui lòng tải lại trang để xem thông tin đơn hàng mới nhất.",reload:"Tải lại trang",
  reduceQuantity:"Hiện chỉ có thể mua {count}. Vui lòng giảm số lượng để tiếp tục.",
  cannotAddQuantity:"Không thể thêm đủ số lượng đã chọn. Vui lòng kiểm tra giỏ hàng.",
  title:"Nông sản tươi, chọn thật dễ.",welcomeImageAlt:"Nông sản tươi vừa thu hoạch tại nông trại",intro:"Nông sản từ các nông trại, có giá theo phần hoặc theo cân.",search:"Tìm nông sản, ví dụ: rau muống, cà chua...",categories:"Danh mục",categoryHint:"Chọn theo nhóm nông sản",all:"Tất cả nông sản",noCategories:"Chưa có danh mục",filter:"Lọc",sort:"Sắp xếp",sortDefault:"Mặc định",sortAsc:"Giá tăng dần",sortDesc:"Giá giảm dần",sortName:"Tên A–Z",csa:"Chỉ sản phẩm có thể dùng CSA",csaHint:"Chỉ áp dụng khi có gói phù hợp",price:"Giá cho lượng mua tối thiểu",priceAll:"Tất cả mức giá",priceLow:"Dưới 25.000đ",priceMid:"25.000–35.000đ",priceHigh:"Trên 35.000đ",clear:"Xóa bộ lọc",results:"sản phẩm",loading:"Đang tải sản phẩm…",loadingMore:"Đang tải thêm sản phẩm…",error:"Không thể tải danh sách sản phẩm.",categoriesError:"Không thể tải danh mục.",retry:"Thử lại",empty:"Chưa có sản phẩm",emptyBody:"Sản phẩm nông sản sẽ được hiển thị tại đây khi có dữ liệu.",noResult:"Không tìm thấy sản phẩm phù hợp",noResultBody:"Thử từ khóa hoặc bộ lọc khác.",csaTitle:"Đồng hành cùng nông trại qua CSA.",csaBody:"CSA là chương trình đăng ký riêng, không phải một sản phẩm trong giỏ hàng.",csaLink:"Tìm hiểu CSA",closeCategories:"Đóng danh mục",filterTitle:"Bộ lọc sản phẩm",closeFilter:"Đóng bộ lọc",view:"Xem"
 },
 en:{
  csaOnly:"CSA only",
  addToCart:"Add to cart",outOfStock:"Out of stock",insufficientStock:"Insufficient stock",unavailable:"No longer available",
  saleModeChanged:"The sale mode changed. Remove the product and add it again.",
  weight:"Weight",weightTooLow:"Minimum {min}",
  weightInvalid:"Enter the weight in kg with up to 3 decimal places.",
  weightRange:"Min. {min} · Max. {max}",weightBelowMinimum:"Below the minimum order weight ({min})",
  weightReduce:"You selected {quantity}. You can now order up to {max}.",
  amountOutOfRange:"Order total is over the limit. Reduce the quantities.",
  weightDisabled:"Products sold by weight are temporarily unavailable to order.",
  contractUpgrade:"Reload the page to see the latest order details.",reload:"Reload page",
  reduceQuantity:"You can buy up to {count}. Reduce the quantity to continue.",
  cannotAddQuantity:"The full quantity could not be added. Please check your cart.",
  title:"Fresh produce, easy to explore.",welcomeImageAlt:"Fresh produce harvested at the farm",intro:"Farm products priced by the selling unit or by weight.",search:"Search produce, for example spinach or tomato...",categories:"Categories",categoryHint:"Browse by produce group",all:"All produce",noCategories:"No categories yet",filter:"Filter",sort:"Sort",sortDefault:"Default",sortAsc:"Price: low to high",sortDesc:"Price: high to low",sortName:"Name A–Z",csa:"CSA-eligible products only",csaHint:"Available with an eligible membership",price:"Price for the minimum purchase",priceAll:"All prices",priceLow:"Under 25,000₫",priceMid:"25,000–35,000₫",priceHigh:"Over 35,000₫",clear:"Clear filters",results:"products",loading:"Loading products…",loadingMore:"Loading more products…",error:"We could not load the product list.",categoriesError:"We could not load categories.",retry:"Try again",empty:"No products yet",emptyBody:"Published farm products will appear here when available.",noResult:"No matching products",noResultBody:"Try another keyword or filter.",csaTitle:"Support farms through CSA.",csaBody:"CSA is a separate membership program, not a product in a shopping cart.",csaLink:"Explore CSA",closeCategories:"Close categories",filterTitle:"Product filters",closeFilter:"Close filters",view:"View"
 }
};
