// ===== ĐỀ 4: ETS 2023 – TEST 1 (READING PART 5 GỐC 30 CÂU + LISTENING + P6/P7) =====
// Trích xuất trực tiếp từ PART 5 TEST 1 RC ETS2023.pdf trong thư mục "đề".

window.ETS_SETS = window.ETS_SETS || {};

window.ETS_SETS.ets2023_t1 = {
  id: "ets2023_t1",
  name: "Đề 11: ETS 2023 – Test 1 (30 câu Part 5 gốc + Nghe & Đọc)",
  badge: "ETS 2023",
  listening: {
    P1: {
      title: "Part 1 – Photographs (Luyện phản xạ Mô tả tranh – Đề bổ trợ)",
      guide: "Bấm nút [▶ Bấm để nghe]. Nội dung 4 đáp án bị ẩn trước khi chọn để mô phỏng phòng thi thật. Bấm vào ảnh để phóng to cực nét.",
      items: [
        { id: "23_L1_1", no: 1, img: "images/p1_ex.jpg",
          options: ["She's sitting at a café table with a laptop.", "She's serving drinks to customers.", "She's carrying a tray outdoors.", "She's sweeping the sidewalk."],
          viOptions: ["Cô ấy đang ngồi tại bàn quán cà phê với máy tính xách tay.", "Cô ấy đang phục vụ đồ uống cho khách.", "Cô ấy đang bưng khay ra ngoài trời.", "Cô ấy đang quét vỉa hè."],
          answer: 0, explain: "Nhân vật đang ngồi bên bàn cùng thiết bị làm việc → <b>(A)</b>." },
        { id: "23_L1_2", no: 2, img: "images/sw_meeting.jpg",
          options: ["They're having a discussion across a table.", "They're moving chairs into a hallway.", "They're painting the office wall.", "They're packing cardboard boxes."],
          viOptions: ["Họ đang thảo luận đối diện qua chiếc bàn.", "Họ đang di chuyển ghế ra hành lang.", "Họ đang sơn tường văn phòng.", "Họ đang đóng thùng các-tông."],
          answer: 0, explain: "Hai người phụ nữ ngồi đối diện tại bàn họp trao đổi công việc → <b>(A)</b>." }
      ]
    },
    P2: {
      title: "Part 2 – Question–Response (Hỏi – Đáp nâng cao • 8 câu)",
      guide: "Bấm [▶ Bấm để nghe]. Chú ý nghe câu trả lời gián tiếp và bẫy từ gần âm.",
      items: [
        { id: "23_L2_7", no: 7, q: "When is the forestry commission releasing its annual report?", viQ: "Khi nào ủy ban lâm nghiệp công bố báo cáo thường niên?",
          options: ["Sometime early next month.", "In the forest reserve.", "Yes, I reported it yesterday."],
          viOptions: ["Khoảng đầu tháng tới.", "Trong khu bảo tồn rừng.", "Vâng, tôi đã báo cáo hôm qua."], answer: 0,
          explain: "Hỏi <b>When</b> → thời gian: <i>Sometime early next month</i>." },
        { id: "23_L2_8", no: 8, q: "Who is in charge of improving the record-keeping system?", viQ: "Ai phụ trách cải tiến hệ thống lưu trữ hồ sơ?",
          options: ["No, it wasn't recorded.", "Ms. Turner in human services.", "At the main library."],
          viOptions: ["Không, nó chưa được ghi lại.", "Bà Turner bên bộ phận dịch vụ nhân sinh.", "Tại thư viện chính."], answer: 1,
          explain: "Hỏi <b>Who</b> → người phụ trách: <i>Ms. Turner</i>." },
        { id: "23_L2_9", no: 9, q: "Should we renew the equipment contract or look for another vendor?", viQ: "Chúng ta nên gia hạn hợp đồng thiết bị hay tìm nhà cung cấp khác?",
          options: ["Let's compare two more quotes before deciding.", "Yes, it's a brand-new contract.", "On the top floor."],
          viOptions: ["Hãy so sánh thêm hai báo giá nữa trước khi quyết định.", "Vâng, đó là hợp đồng mới.", "Trên tầng cao nhất."], answer: 0,
          explain: "Câu hỏi lựa chọn trả lời gián tiếp rất tự nhiên: <i>so sánh thêm hai báo giá trước khi quyết định</i>. Loại (B) vì có <i>Yes</i>." },
        { id: "23_L2_10", no: 10, q: "Why didn't the clients receive a password-change alert?", viQ: "Tại sao khách hàng không nhận được thông báo đổi mật khẩu?",
          options: ["They had an outdated e-mail address on file.", "Change it every ninety days.", "No, I wasn't alerted."],
          viOptions: ["Họ đang lưu địa chỉ email cũ trong hồ sơ.", "Đổi nó mỗi chín mươi ngày.", "Không, tôi không được báo."], answer: 0,
          explain: "Hỏi <b>Why</b> → nêu nguyên nhân trực tiếp: <i>email cũ trong hồ sơ</i>." },
        { id: "23_L2_11", no: 11, q: "The harbor looks much busier than it did last summer.", viQ: "Cảng nhìn nhộn nhịp hơn hẳn mùa hè năm ngoái.",
          options: ["Yes, container traffic has doubled since the expansion.", "At Pier 4.", "It's a busy weekend."],
          viOptions: ["Đúng vậy, lưu lượng tàu container đã tăng gấp đôi từ sau khi mở rộng.", "Ở bến số 4.", "Đó là cuối tuần bận rộn."], answer: 0,
          explain: "Câu nhận xét → đồng tình và bổ sung số liệu liên quan." },
        { id: "23_L2_12", no: 12, q: "Where should I place the fried potatoes once they're coated in spices?", viQ: "Tôi nên đặt khoai tây đã tẩm gia vị ở đâu?",
          options: ["Directly into the deep fryer.", "About fifteen minutes.", "They taste delicious."],
          viOptions: ["Thả thẳng vào chảo chiên ngập dầu.", "Khoảng mười lăm phút.", "Chúng rất ngon."], answer: 0,
          explain: "Hỏi <b>Where</b> → vị trí: <i>Directly into the deep fryer</i>." },
        { id: "23_L2_13", no: 13, q: "How long has Dr. Kwan been teaching medieval history?", viQ: "Tiến sĩ Kwan đã giảng dạy lịch sử trung cổ được bao lâu rồi?",
          options: ["More than twelve years.", "In the humanities building.", "She is highly qualified."],
          viOptions: ["Hơn mười hai năm.", "Trong tòa nhà nhân văn.", "Cô ấy có chuyên môn rất cao."], answer: 0,
          explain: "Hỏi <b>How long</b> → khoảng thời gian: <i>More than twelve years</i>." },
        { id: "23_L2_14", no: 14, q: "Wouldn't it be faster to take the bus line downtown?", viQ: "Chẳng phải đi xe buýt vào trung tâm sẽ nhanh hơn sao?",
          options: ["Actually, the morning express bus is usually packed.", "A round-trip pass costs ten dollars.", "Drive down Oak Street."],
          viOptions: ["Thực ra tuyến xe buýt nhanh buổi sáng thường chật kín.", "Vé khứ hồi giá 10 đô la.", "Lái xe xuống phố Oak."], answer: 0,
          explain: "Phản hồi tự nhiên cho câu hỏi gợi ý phủ định <i>Wouldn't it be...?</i>." }
      ]
    },
    P3: {
      title: "Part 3 – Conversations (Hội thoại thực chiến • ETS 2023 Test 1)",
      guide: "Đọc trước câu hỏi rồi bấm [▶ Bấm để nghe]. Audio phân vai giọng Nam [M] và Nữ [W].",
      sets: [
        {
          id: "23_L3_A", range: "32–34",
          script: [
            { sp: "M", t: "Hi Ms. Toba, thanks for encouraging our sales team at yesterday's meeting. Everyone feels really motivated for the next quarter.", vi: "Chào cô Toba, cảm ơn cô đã động viên đội kinh doanh trong cuộc họp hôm qua. Mọi người rất có động lực cho quý tới." },
            { sp: "W", t: "I'm glad to hear that! Our partnership with ERI Finance is officially launching next Monday, so we'll have new service packages to offer clients.", vi: "Tôi rất vui khi nghe vậy! Quan hệ hợp tác với ERI Finance sẽ chính thức khởi động thứ Hai tới, chúng ta sẽ có gói dịch vụ mới cho khách hàng." },
            { sp: "M", t: "Should I update the client presentation slides with the new pricing table?", vi: "Tôi có nên cập nhật bảng giá mới vào slide thuyết trình khách hàng không?" },
            { sp: "W", t: "Yes, please do that this afternoon and share the updated deck with all account managers.", vi: "Có, vui lòng làm việc đó chiều nay và gửi bản cập nhật cho toàn bộ quản lý khách hàng nhé." }
          ],
          questions: [
            { no: 32, q: "What did Ms. Toba do at yesterday's meeting?", options: ["She fired a manager.", "She encouraged the sales team.", "She canceled a partnership.", "She moved to a new office."], answer: 1, explain: "<i>thanks for encouraging our sales team at yesterday's meeting</i> → <b>(B)</b>." },
            { no: 33, q: "What will happen next Monday?", options: ["A partnership will launch.", "A factory will close.", "A branch will relocate.", "A fee will be waived."], answer: 0, explain: "<i>Our partnership with ERI Finance is officially launching next Monday</i> → <b>(A)</b>." },
            { no: 34, q: "What does the woman ask the man to do?", options: ["Call ERI Finance", "Update presentation slides", "Print contracts", "Book a hotel"], answer: 1, explain: "<i>update the client presentation slides with the new pricing table</i> → <b>(B)</b>." }
          ]
        }
      ]
    },
    P4: {
      title: "Part 4 – Talks (Độc thoại thông báo • ETS 2023 Test 1)",
      guide: "Đọc trước 3 câu hỏi rồi bấm [▶ Bấm để nghe].",
      sets: [
        {
          id: "23_L4_A", range: "71–73",
          script: [
            { sp: "N", t: "Good morning, everyone. This is a quick announcement about the renovated company gym on the second floor. Starting Wednesday morning, the facility will officially reopen to all employees. It has been equipped with brand-new free weights, treadmills, and stretching mats. Please note that before using the machines for the first time, all staff must attend a short ten-minute safety orientation at the front desk.", vi: "Chào buổi sáng mọi người. Đây là thông báo ngắn về phòng tập công ty vừa cải tạo ở tầng hai. Bắt đầu sáng thứ Tư, phòng tập mở cửa lại cho toàn bộ nhân viên với tạ rời, máy chạy bộ và thảm tập mới. Lưu ý trước khi dùng máy lần đầu, nhân viên phải tham gia buổi hướng dẫn an toàn 10 phút tại quầy lễ tân." }
          ],
          questions: [
            { no: 71, q: "Where is the renovated gym located?", options: ["On the first floor", "On the second floor", "In the basement", "Across the street"], answer: 1, explain: "<i>the renovated company gym on the second floor</i> → <b>(B)</b>." },
            { no: 72, q: "When will the gym reopen?", options: ["Monday", "Tuesday", "Wednesday", "Friday"], answer: 2, explain: "<i>Starting Wednesday morning, the facility will officially reopen</i> → <b>(C)</b>." },
            { no: 73, q: "What must employees do before using the machines?", options: ["Pay a monthly fee", "Attend a safety orientation", "Bring their own weights", "Sign up online a week early"], answer: 1, explain: "<i>all staff must attend a short ten-minute safety orientation</i> → <b>(B)</b>." }
          ]
        }
      ]
    }
  },
  reading: {
    P5: {
      title: "Part 5 – Incomplete Sentences (Trọn bộ 30 câu gốc ETS 2023 – Test 1)",
      guide: "Trọn bộ 30 câu gốc 101–130 trích trực tiếp từ PART 5 TEST 1 RC ETS 2023 kèm dịch nghĩa & phân tích ngữ pháp chi tiết.",
      items: [
        { no: 101, tag: "Thì động từ (Chủ động/Bị động)", q: "When she held her last meeting, Ms. Toba ------- her sales staff to perform even better next quarter.", options: ["encourage", "is encouraging", "encouraged", "was encouraged"], answer: 2,
          vi: "Khi tổ chức cuộc họp gần đây nhất, cô Toba đã động viên đội ngũ kinh doanh đạt thành tích tốt hơn nữa vào quý tới.",
          explain: "Mệnh đề trạng ngữ ở quá khứ (<i>When she held...</i>), có tân ngữ <i>her sales staff</i> → chọn quá khứ đơn chủ động <b>(C) encouraged</b>." },
        { no: 102, tag: "Giới từ cố định", q: "All staff have been informed ------- the proposed partnership with ERI Finance.", options: ["for", "about", "to", "at"], answer: 1,
          vi: "Toàn bộ nhân viên đã được thông báo về mối quan hệ đối tác được đề xuất với ERI Finance.",
          explain: "Cấu trúc cố định: <b>be informed about / of + something</b> = được thông báo về điều gì → <b>(B) about</b>." },
        { no: 103, tag: "Tính từ sở hữu", q: "On Friday, Mr. Nakamura will discuss ------- ideas for supporting busy waiters.", options: ["his", "him", "himself", "he"], answer: 0,
          vi: "Vào thứ Sáu, ông Nakamura sẽ thảo luận những ý tưởng của ông ấy nhằm hỗ trợ các nhân viên phục vụ bận rộn.",
          explain: "Trước danh từ <i>ideas</i> cần tính từ sở hữu chỉ Mr. Nakamura → <b>(A) his</b>." },
        { no: 104, tag: "Từ vựng động từ", q: "The Forestry Commission was created to ------- the state's natural resources and wildlife.", options: ["allow", "manage", "succeed", "finish"], answer: 1,
          vi: "Ủy ban Lâm nghiệp được thành lập để quản lý tài nguyên thiên nhiên và động vật hoang dã của bang.",
          explain: "Collocation: <b>manage natural resources</b> = quản lý tài nguyên thiên nhiên → <b>(B) manage</b>." },
        { no: 105, tag: "Từ loại (Trạng từ)", q: "By following established guidelines, construction workers will be able to complete their tasks -------.", options: ["safety", "safe", "safeness", "safely"], answer: 3,
          vi: "Bằng cách tuân thủ các hướng dẫn đã ban hành, công nhân xây dựng sẽ hoàn thành công việc một cách an toàn.",
          explain: "Bổ nghĩa cho động từ <i>complete their tasks</i> cần <b>trạng từ</b> ở cuối câu → <b>(D) safely</b>." },
        { no: 106, tag: "Từ vựng tính từ", q: "With her numerous credentials, Dr. Kwan is highly ------- to teach medieval history at Maston University.", options: ["arranged", "ready", "available", "qualified"], answer: 3,
          vi: "Với nhiều bằng cấp và chứng chỉ, Tiến sĩ Kwan có trình độ chuyên môn cao để giảng dạy lịch sử trung cổ tại Đại học Maston.",
          explain: "<b>be highly qualified to + V</b> = đủ trình độ/năng lực cao để làm gì → <b>(D) qualified</b>." },
        { no: 107, tag: "Từ loại (Danh từ)", q: "------- at the annual technology conference is mandatory for all engineers at the Treemont Corporation.", options: ["Attendance", "Attend", "Attends", "Attended"], answer: 0,
          vi: "Việc tham dự hội nghị công nghệ thường niên là bắt buộc đối với toàn bộ kỹ sư của Tập đoàn Treemont.",
          explain: "Cần danh từ làm chủ ngữ số ít đứng trước động từ <i>is mandatory</i> → <b>(A) Attendance</b> (sự tham dự)." },
        { no: 108, tag: "Từ vựng trạng từ", q: "The café ------- features poets, folk singers, and drama groups on its stage.", options: ["tightly", "occasionally", "vaguely", "realistically"], answer: 1,
          vi: "Quán cà phê thỉnh thoảng mời các nhà thơ, ca sĩ dân ca và nhóm kịch biểu diễn trên sân khấu của mình.",
          explain: "Trạng từ tần suất hợp nghĩa: <b>occasionally</b> = thỉnh thoảng → <b>(B)</b>." },
        { no: 109, tag: "Liên từ mệnh đề danh từ", q: "Before the seminar began, attendees were assured ------- all scheduled presenters would appear.", options: ["who", "around", "that", "therefore"], answer: 2,
          vi: "Trước khi hội thảo bắt đầu, người tham dự được cam đoan rằng tất cả các diễn giả theo lịch đều sẽ xuất hiện.",
          explain: "<b>be assured that + S + V</b> = được đảm bảo rằng → <b>(C) that</b>." },
        { no: 110, tag: "Giới từ nêu ví dụ", q: "Forever Pet has been a leader in bringing new products, ------- Fun Bone and Chew Right, to the market.", options: ["however", "furthermore", "as if", "such as"], answer: 3,
          vi: "Forever Pet là đơn vị dẫn đầu trong việc đưa các sản phẩm mới, chẳng hạn như Fun Bone và Chew Right, ra thị trường.",
          explain: "Đưa ra ví dụ danh từ cụ thể → <b>(D) such as</b> (= ví dụ như)." },
        { no: 111, tag: "Danh động từ sau giới từ", q: "Ms. Turner is in charge of ------- the organization of records in the human services department.", options: ["improve", "improved", "improving", "improvement"], answer: 2,
          vi: "Bà Turner chịu trách nhiệm cải thiện việc sắp xếp hồ sơ trong phòng dịch vụ nhân sinh.",
          explain: "Sau giới từ <i>of</i> và phía trước có tân ngữ <i>the organization</i> → cần <b>V-ing</b>: <b>(C) improving</b>." },
        { no: 112, tag: "Từ vựng danh từ", q: "Sheefon Bank clients always receive an e-mail or text ------- following any change to their account password.", options: ["issue", "alert", "claim", "member"], answer: 1,
          vi: "Khách hàng ngân hàng Sheefon luôn nhận được email hoặc tin nhắn cảnh báo sau mỗi lần thay đổi mật khẩu tài khoản.",
          explain: "<b>text alert</b> = tin nhắn cảnh báo/thông báo tức thì → <b>(B) alert</b>." },
        { no: 113, tag: "Từ loại (Tính từ)", q: "A drop in consumer demand has led to a ------- decrease in the production of large pickup trucks.", options: ["remark", "remarked", "remarking", "remarkable"], answer: 3,
          vi: "Sự sụt giảm nhu cầu tiêu dùng đã dẫn đến mức giảm đáng kể trong sản xuất xe bán tải cỡ lớn.",
          explain: "Giữa <i>a</i> và danh từ <i>decrease</i> cần tính từ: <b>a remarkable decrease</b> = sự sụt giảm đáng chú ý → <b>(D) remarkable</b>." },
        { no: 114, tag: "Từ vựng trạng từ", q: "After coating the potatoes in flour and spices, chefs should place them ------- into the deep fryer.", options: ["rarely", "honestly", "doubtfully", "directly"], answer: 3,
          vi: "Sau khi phủ bột và gia vị lên khoai tây, đầu bếp nên cho trực tiếp chúng vào chảo chiên ngập dầu.",
          explain: "Cho <b>trực tiếp</b> vào nồi chiên → <b>(D) directly</b>." },
        { no: 115, tag: "Tính từ sở hữu", q: "Several banks have released applications that allow ------- customers to pay bills easily by phone.", options: ["their", "they", "them", "themselves"], answer: 0,
          vi: "Một số ngân hàng đã phát hành ứng dụng cho phép khách hàng của họ thanh toán hóa đơn dễ dàng qua điện thoại.",
          explain: "Trước danh từ <i>customers</i> cần tính từ sở hữu thay cho <i>Several banks</i> (số nhiều) → <b>(A) their</b>." },
        { no: 116, tag: "Từ vựng động từ", q: "The personnel department will ------- only those applicants who have five or more years of experience for the position.", options: ["participate", "consider", "grant", "make"], answer: 1,
          vi: "Phòng nhân sự sẽ chỉ cân nhắc những ứng viên có từ năm năm kinh nghiệm trở lên cho vị trí này.",
          explain: "<b>consider applicants</b> = cân nhắc/xem xét hồ sơ ứng viên → <b>(B) consider</b>." },
        { no: 117, tag: "Từ loại (Trạng từ)", q: "Employees of Belfore Electronics Ltd. are ------- involved in community-assistance programs.", options: ["active", "actively", "activate", "activity"], answer: 1,
          vi: "Nhân viên của Belfore Electronics Ltd. tích cực tham gia vào các chương trình hỗ trợ cộng đồng.",
          explain: "Bổ nghĩa cho tính từ/phân từ <i>involved</i> → dùng trạng từ: <b>be actively involved in</b> → <b>(B) actively</b>." },
        { no: 118, tag: "Từ vựng động từ", q: "The executives at Macalter Equipment decided they would not ------- the contract without major changes.", options: ["renew", "consume", "identify", "resemble"], answer: 0,
          vi: "Ban lãnh đạo Macalter Equipment quyết định sẽ không gia hạn hợp đồng nếu không có những thay đổi lớn.",
          explain: "Collocation: <b>renew a contract</b> = gia hạn hợp đồng → <b>(A) renew</b>." },
        { no: 119, tag: "Từ loại (Tính từ)", q: "Wet suits are made with a ------- layer of rubber that traps heat and keeps divers warm.", options: ["protect", "protects", "protective", "protectively"], answer: 2,
          vi: "Đồ lặn được làm bằng một lớp cao su bảo vệ giúp giữ nhiệt và giữ ấm cho thợ lặn.",
          explain: "Giữa <i>a</i> và danh từ <i>layer</i> cần tính từ: <b>a protective layer</b> = lớp bảo vệ → <b>(C) protective</b>." },
        { no: 120, tag: "Từ vựng danh từ", q: "Newcamp Services managers will meet to discuss the proposed ------- of three smaller branches into one large branch.", options: ["security", "bracket", "connector", "merger"], answer: 3,
          vi: "Các quản lý của Newcamp Services sẽ họp bàn về đề xuất sáp nhập ba chi nhánh nhỏ thành một chi nhánh lớn.",
          explain: "Hợp nhất ba chi nhánh nhỏ thành một chi nhánh lớn = <b>sự sáp nhập (merger)</b> → <b>(D)</b>." },
        { no: 121, tag: "Từ loại (Tính từ)", q: "At Yarzen Technology, clients' records are ------- and can only be accessed by a small group of fund managers.", options: ["confide", "confidential", "confidentially", "confidentiality"], answer: 1,
          vi: "Tại Yarzen Technology, hồ sơ khách hàng được bảo mật và chỉ nhóm nhỏ quản lý quỹ mới truy cập được.",
          explain: "Sau động từ to be <i>are</i> cần tính từ: <b>be confidential</b> = mang tính bảo mật → <b>(B) confidential</b>." },
        { no: 122, tag: "Từ vựng danh từ", q: "The featured panel at the NHJ Medical Conference will discuss recent ------- in online health-care services.", options: ["memories", "varieties", "trends", "rehearsals"], answer: 2,
          vi: "Phiên thảo luận nổi bật tại Hội nghị Y khoa NHJ sẽ bàn về những xu hướng gần đây trong dịch vụ chăm sóc sức khỏe trực tuyến.",
          explain: "Collocation: <b>recent trends in + lĩnh vực</b> = các xu hướng gần đây trong... → <b>(C) trends</b>." },
        { no: 123, tag: "Bị động hiện tại đơn", q: "All of Millville's restaurants ------- several times a year by the city health department.", options: ["inspect", "inspected", "are inspecting", "are inspected"], answer: 3,
          vi: "Tất cả nhà hàng ở Millville đều được sở y tế thành phố kiểm tra vài lần mỗi năm.",
          explain: "Dấu hiệu <i>by the city health department</i> + tần suất <i>several times a year</i> → bị động hiện tại đơn <b>(D) are inspected</b>." },
        { no: 124, tag: "Từ vựng tính từ", q: "Sweet Sunlight Bakery has steadily built a ------- base of customers with its delicious cookies and cakes.", options: ["brief", "loyal", "strict", "careful"], answer: 1,
          vi: "Tiệm bánh Sweet Sunlight đã đều đặn xây dựng một tệp khách hàng trung thành nhờ bánh quy và bánh ngọt thơm ngon.",
          explain: "Collocation: <b>a loyal base of customers</b> = tệp khách hàng trung thành → <b>(B) loyal</b>." },
        { no: 125, tag: "Chủ ngữ số nhiều", q: "According to financial analysts, ------- in medical technology companies are expected to increase in value.", options: ["invest", "investing", "invested", "investments"], answer: 3,
          vi: "Theo các nhà phân tích tài chính, các khoản đầu tư vào công ty công nghệ y tế dự kiến sẽ tăng giá trị.",
          explain: "Động từ chính chia số nhiều <b>are expected</b> → cần danh từ số nhiều làm chủ ngữ: <b>(D) investments</b>. (<i>investing</i> là V-ing đi với động từ số ít)." },
        { no: 126, tag: "Từ vựng tính từ", q: "The city's harbor is ------- to container ships and fishing vessels of all sizes.", options: ["accessible", "formal", "reasonable", "likely"], answer: 0,
          vi: "Cảng của thành phố dễ tiếp cận / mở cửa cho tàu container và tàu cá mọi kích cỡ.",
          explain: "<b>be accessible to + đối tượng</b> = có thể tiếp cận được đối với → <b>(A) accessible</b>." },
        { no: 127, tag: "Trạng từ kết quả", q: "Maya's Dancewear expanded its advertising markets, and sales have ------- increased.", options: ["controlling", "consequently", "beneath", "even though"], answer: 1,
          vi: "Maya's Dancewear đã mở rộng thị trường quảng cáo, và do đó doanh số đã tăng lên.",
          explain: "Chỉ kết quả (nằm giữa trợ động từ <i>have</i> và động từ chính <i>increased</i>): <b>consequently</b> (= do đó / vì vậy) → <b>(B)</b>." },
        { no: 128, tag: "Liên từ thời gian", q: "Dobson Ice Cream will not introduce any new flavors ------- the customer survey results are analyzed.", options: ["around", "until", "despite", "past"], answer: 1,
          vi: "Kem Dobson sẽ không ra mắt bất kỳ hương vị mới nào cho đến khi kết quả khảo sát khách hàng được phân tích.",
          explain: "<b>not ... until + S + V</b> = sẽ không ... cho tới khi → <b>(B) until</b>." },
        { no: 129, tag: "Bị động hiện tại hoàn thành", q: "The renovated company gym ------- with free weights and exercise machines.", options: ["will equip", "to equip", "has been equipped", "is equipping"], answer: 2,
          vi: "Phòng tập thể dục cải tạo của công ty đã được trang bị tạ rời và máy tập.",
          explain: "Cấu trúc cố định bị động: <b>be equipped with + thiết bị</b> (được trang bị bằng...) → <b>(C) has been equipped</b>." },
        { no: 130, tag: "Giới từ thay thế", q: "------- driving their cars, workers who travel to the town center should use the bus lines.", options: ["Because of", "Instead of", "Whenever", "Although"], answer: 1,
          vi: "Thay vì lái ô tô riêng, những công nhân đi vào trung tâm thị trấn nên sử dụng các tuyến xe buýt.",
          explain: "Sau chỗ trống là cụm <b>V-ing</b> (<i>driving their cars</i>) → cần giới từ chỉ sự thay thế: <b>(B) Instead of</b> (= thay vì)." }
      ]
    },
    P6: {
      title: "Part 6 – Text Completion (Đề bổ trợ ETS 2023 Test 1)",
      guide: "Hoàn thành 4 chỗ trống trong thông báo nội bộ.",
      sets: [
        {
          id: "23_R6_131", range: "131–134", type: "E-mail (Thông báo mở phòng tập)",
          passage: "<p><b>To:</b> All Staff | <b>Subject:</b> Reopening of Second-Floor Gym</p><p>We are pleased to announce that our newly renovated fitness center will reopen next Wednesday. The facility has been ---(131)--- with modern cardio machines, free weights, and locker rooms. ---(132)---. To ensure everyone exercises safely, please attend a brief orientation session ---(133)--- your first workout. Sign-up sheets are available at the reception desk, and attendance is ---(134)--- free for all full-time employees.</p>",
          viPassage: "Chúng tôi vui mừng thông báo phòng tập cải tạo sẽ mở cửa lại vào thứ Tư tới, đã được trang bị máy tập hiện đại, tạ rời và phòng thay đồ. Phòng tập mở từ 6h sáng đến 9h tối các ngày trong tuần. Vui lòng dự buổi hướng dẫn ngắn trước buổi tập đầu tiên. Toàn bộ nhân viên chính thức được tham gia hoàn toàn miễn phí.",
          questions: [
            { no: 131, q: "(131)", options: ["equip", "equipped", "equipping", "equipment"], answer: 1, explain: "Cấu trúc bị động <i>has been + V3</i>: <b>equipped with</b> → <b>(B)</b>." },
            { no: 132, q: "(132) Điền câu phù hợp nhất", options: ["The gym will be open from 6:00 A.M. to 9:00 P.M. on weekdays.", "Construction noise will continue all month.", "All memberships are nonrefundable.", "The parking lot is under repair."], answer: 0, explain: "Bổ sung giờ mở cửa ngay sau câu giới thiệu cơ sở vật chất." },
            { no: 133, q: "(133)", options: ["before", "among", "during", "despite"], answer: 0, explain: "Dự hướng dẫn an toàn <b>trước khi</b> tập buổi đầu → <b>(A) before</b>." },
            { no: 134, q: "(134)", options: ["complete", "completely", "completion", "completed"], answer: 1, explain: "Trạng từ bổ nghĩa tính từ <i>free</i>: <b>completely free</b> → <b>(B)</b>." }
          ]
        }
      ]
    },
    P7: {
      title: "Part 7 – Reading Comprehension (Đọc hiểu ngắn ETS 2023 Test 1)",
      guide: "Đọc thông báo và trả lời 2 câu hỏi suy luận & tìm chi tiết.",
      sets: [
        {
          id: "23_R7_147", range: "147–148", type: "Press Release (Thông cáo sáp nhập)",
          passage: "<div class='doc-box'><p><b>Newcamp Services Announces Branch Merger</b></p><p>Effective August 1, Newcamp Services will consolidate its three smaller downtown offices into one expanded regional center on Harbor Boulevard. All client records will remain strictly confidential and will transfer automatically to our upgraded database. Clients do not need to submit any new paperwork, and their assigned fund managers will remain the same.</p></div>",
          viPassage: "Từ 1/8, Newcamp Services sáp nhập ba văn phòng nhỏ trung tâm thành một trung tâm lớn tại đại lộ Harbor. Hồ sơ khách hàng vẫn bảo mật tuyệt đối và tự động chuyển sang hệ thống mới. Khách không cần nộp lại giấy tờ và người quản lý quỹ không đổi.",
          questions: [
            { no: 147, q: "What will happen on August 1?", options: ["Newcamp Services will close permanently.", "Three offices will merge into one center.", "Clients will change fund managers.", "Paper records will be mailed to clients."], answer: 1, explain: "<i>consolidate its three smaller downtown offices into one expanded regional center</i> → <b>(B)</b>." },
            { no: 148, q: "What are clients asked to do?", options: ["Sign new contracts", "Visit the Harbor Boulevard office", "Update their passwords", "Take no action regarding paperwork"], answer: 3, explain: "<i>Clients do not need to submit any new paperwork</i> → <b>(D)</b>." }
          ]
        }
      ]
    }
  }
};