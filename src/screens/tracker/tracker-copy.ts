import type { Locale } from "@/types";
const en = {
  title: "From Seed to Harvest — CSA Growth Tracker",
  intro:
    "Every 6-month CSA signup grows a farmer's story forward. Watch each one move from getting started, to providing for their family, to becoming a leader others can learn from.",
  liveNoteTitle: "Live CSA signup data.",
  liveNoteBody:
    "This tracker shows the current 1-month and 6-month signup totals recorded for participating farms and updates as new totals are added.",
  milestones: {
    seedPlanted: {
      label: "Seed planted",
      description: "The first signups are putting this farm community in motion.",
    },
    gettingStarted: {
      label: "Getting Started",
      description: "A growing group is helping the farm plan with confidence.",
    },
    providingForFamily: {
      label: "Providing for Family",
      description: "CSA support is helping provide for a farming family.",
    },
    communityLeader: {
      label: "Community Leader",
      description: "A strong CSA community is helping this farm lead the way.",
    },
  },
  stats: {
    farms: "FARMERS IN THE GROUP",
    oneMonth: "TOTAL 1-MONTH SIGNUPS",
    sixMonth: "TOTAL 6-MONTH SIGNUPS",
    leaders: "COMMUNITY LEADERS REACHED",
  },
  legendLabel: "CSA growth milestones",
  thresholdLabel: "{count} 6-month signups",
  fieldTitle: "Farms growing with their communities",
  fieldSubtitle: "Every signup helps a farm build a steadier future, one household at a time.",
  loading: "Loading farm growth…",
  emptyTitle: "No farms to show yet",
  emptyBody: "Visible tracker farms will appear here when they are available.",
  errorTitle: "We could not load the farm tracker",
  errorBody: "Please try again.",
  retry: "Try again",
  farmGridTitle: "Farm growth details",
  signupGoal: "/ {count}",
  sixMonthSignupLabel: "6-month signups",
  oneMonthSignupLabel: "one-month signups",
  nextMilestoneOne: "{remaining} more 6-month signup gets {name} to “{milestone}” — {description}",
  nextMilestoneMany:
    "{remaining} more 6-month signups gets {name} to “{milestone}” — {description}",
  leaderMessage:
    "{name} has reached {milestone} — the highest milestone! Every extra 6-month signup keeps strengthening their work.",
  leaderBadge: "Community Leader reached",
  viewFarmer: "View farm details",
  farmerProfile: "Farm details",
  aboutFarmer: "About this farm",
  closeFarmerDetails: "Close farm details",
  farmPhotos: "Farm photos",
  viewPhoto: "View photo",
  closeImageViewer: "Close image viewer",
  previousImage: "Previous image",
  nextImage: "Next image",
  photoViewer: "Farm photo viewer",
  fieldLabel: "CSA farm growth field",
  farmLabel: "Growth details for {name}",
  progressLabel:
    "{name}: {count} total 6-month signups from the beginning until now, {percent}% toward Community Leader",
  photoCount: "{count} photos",
  photoCountOne: "{count} photo",
  photoLabel: "Open farm photo {index} of {count}",
};
const vi: typeof en = {
  title: "Từ hạt giống đến mùa thu hoạch — Hành trình phát triển CSA",
  intro:
    "Mỗi lượt đăng ký CSA 6 tháng giúp câu chuyện của người nông dân tiến về phía trước. Hãy dõi theo từng nông trại từ những bước khởi đầu, đến khi chăm lo cho gia đình, rồi trở thành người dẫn dắt để cộng đồng học hỏi.",
  liveNoteTitle: "Dữ liệu đăng ký CSA đang được cập nhật.",
  liveNoteBody:
    "Bảng theo dõi hiển thị tổng lượt đăng ký gói 1 tháng và 6 tháng hiện tại đã được ghi nhận cho các nông trại tham gia và cập nhật khi có số liệu mới.",
  milestones: {
    seedPlanted: {
      label: "Hạt giống đã gieo",
      description: "Những lượt đăng ký đầu tiên đang khởi động cộng đồng quanh nông trại.",
    },
    gettingStarted: {
      label: "Bắt đầu phát triển",
      description: "Một nhóm thành viên đang lớn dần, giúp nông trại tự tin lên kế hoạch.",
    },
    providingForFamily: {
      label: "Chăm lo cho gia đình",
      description: "Sự đồng hành qua CSA đang góp phần chăm lo cho một gia đình nông dân.",
    },
    communityLeader: {
      label: "Dẫn dắt cộng đồng",
      description:
        "Một cộng đồng CSA vững mạnh đang giúp nông trại mở đường cho những thay đổi tích cực.",
    },
  },
  stats: {
    farms: "NÔNG TRẠI TRONG NHÓM",
    oneMonth: "TỔNG LƯỢT ĐĂNG KÝ GÓI 1 THÁNG",
    sixMonth: "TỔNG LƯỢT ĐĂNG KÝ GÓI 6 THÁNG",
    leaders: "ĐÃ ĐẠT MỐC DẪN DẮT CỘNG ĐỒNG",
  },
  legendLabel: "Các cột mốc phát triển CSA",
  thresholdLabel: "{count} lượt đăng ký gói 6 tháng",
  fieldTitle: "Những nông trại lớn lên cùng cộng đồng",
  fieldSubtitle:
    "Mỗi lượt đăng ký giúp nông trại xây dựng một tương lai ổn định hơn, từng gia đình một.",
  loading: "Đang tải hành trình của các nông trại…",
  emptyTitle: "Chưa có nông trại để hiển thị",
  emptyBody: "Các nông trại đang được hiển thị công khai sẽ xuất hiện tại đây khi có dữ liệu.",
  errorTitle: "Không thể tải hành trình nông trại",
  errorBody: "Vui lòng thử lại.",
  retry: "Thử lại",
  farmGridTitle: "Chi tiết phát triển của các nông trại",
  signupGoal: "/ {count}",
  sixMonthSignupLabel: "lượt đăng ký gói 6 tháng",
  oneMonthSignupLabel: "lượt đăng ký gói 1 tháng",
  nextMilestoneOne:
    "Thêm {remaining} lượt đăng ký gói 6 tháng sẽ đưa {name} đến cột mốc “{milestone}” — {description}",
  nextMilestoneMany:
    "Thêm {remaining} lượt đăng ký gói 6 tháng sẽ đưa {name} đến cột mốc “{milestone}” — {description}",
  leaderMessage:
    "{name} đã đạt cột mốc cao nhất {milestone} — một người dẫn dắt cộng đồng! Mỗi lượt đăng ký gói 6 tháng tiếp theo tiếp tục củng cố công việc của nông trại.",
  leaderBadge: "Đã đạt mốc Dẫn dắt cộng đồng",
  viewFarmer: "Xem chi tiết nông trại",
  farmerProfile: "Thông tin nông trại",
  aboutFarmer: "Giới thiệu nông trại",
  closeFarmerDetails: "Đóng thông tin nông trại",
  farmPhotos: "Ảnh nông trại",
  viewPhoto: "Xem ảnh",
  closeImageViewer: "Đóng trình xem ảnh",
  previousImage: "Ảnh trước",
  nextImage: "Ảnh tiếp theo",
  photoViewer: "Trình xem ảnh nông trại",
  fieldLabel: "Khu vực theo dõi sự phát triển của các nông trại CSA",
  farmLabel: "Thông tin phát triển của {name}",
  progressLabel:
    "{name}: {count} tổng lượt đăng ký gói 6 tháng từ khi bắt đầu đến nay, đạt {percent}% chặng đường đến cột mốc Dẫn dắt cộng đồng",
  photoCount: "{count} ảnh",
  photoCountOne: "{count} ảnh",
  photoLabel: "Mở ảnh nông trại {index} trên {count}",
};
export type TrackerCopy = typeof en;
export const trackerCopy = (locale: Locale): TrackerCopy => (locale === "en" ? en : vi);
