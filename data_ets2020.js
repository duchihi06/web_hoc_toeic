// ===== BỘ ĐỀ ÔN TOEIC 4 KỸ NĂNG =====
// Biên soạn dựa trên cấu trúc & câu hỏi bộ đề ETS 2020 (Test 1) trong thư mục "đề".
// Audio Listening do web tự đọc (giọng máy Text-to-Speech) theo kịch bản tự soạn.
window.ETS_SETS = window.ETS_SETS || {}; var TESTS = {};

TESTS.listening = {
  P1: {
    title: "Part 1 – Photographs (Mô tả tranh)",
    guide: "Bấm ▶ Nghe. Bạn sẽ nghe 4 câu (A)(B)(C)(D) mô tả bức tranh. Chọn câu mô tả ĐÚNG NHẤT. Nội dung các câu bị ẩn cho tới khi bạn chọn – giống thi thật.",
    items: [
      { id: "L1_1", no: 1, img: "images/p1_q1.jpg",
        options: ["She's planting a tree.", "She's watering some flowers.", "She's opening a window.", "She's sweeping a porch."],
        answer: 1,
        explain: "Người phụ nữ đang cầm bình tưới và nước đang chảy vào chậu hoa → <b>watering some flowers</b>. (A) sai: không trồng cây. (C) sai: cửa sổ không được mở. (D) sai: không có hành động quét (sweep)." },
      { id: "L1_2", no: 2, img: "images/p1_q2.jpg",
        options: ["They're hanging a picture on the wall.", "They're closing a window.", "They're examining a large drawing.", "They're shaking hands."],
        answer: 2,
        explain: "Hai người đàn ông đang cúi xuống nhìn một bản vẽ lớn trên bàn → <b>examining a large drawing</b> (examine = xem xét kỹ). Bẫy (A): có khung tranh trên tường nhưng không ai đang treo. Bẫy (B): có cửa sổ nhưng không ai đóng." },
      { id: "L1_3", no: 3, img: "images/p1_q3.jpg",
        options: ["A woman is typing on a keyboard.", "A man is putting books on a shelf.", "A woman is talking on the phone.", "They're sitting across from each other."],
        answer: 0,
        explain: "Người phụ nữ ngồi trước 2 màn hình, tay đặt trên bàn phím → <b>typing on a keyboard</b>. (B) sai: người đàn ông đang đứng đọc, không xếp sách. (C) bẫy: có điện thoại trên bàn nhưng cô ấy không nghe máy. (D) sai: người đàn ông đang đứng." },
      { id: "L1_4", no: 4, img: "images/p1_q4.jpg",
        options: ["A chair is being moved into a hallway.", "Some clothing is hanging in a closet.", "A bag has been left on the floor.", "A map is being taped to a wall."],
        answer: 1,
        explain: "Tranh KHÔNG có người → loại ngay các câu bị động tiếp diễn <b>is being + V3</b> (A, D) vì cần có người đang thực hiện. Áo khoác đang treo trong tủ/hốc tường → <b>Some clothing is hanging in a closet</b>. (C) sai: túi nằm trên xe đẩy, không phải trên sàn." },
      { id: "L1_5", no: 5, img: "images/p1_q5.jpg",
        options: ["A man is wiping a counter.", "A man is scooping some food.", "Some pots are being washed.", "A woman is stacking cups on a shelf."],
        answer: 1,
        explain: "Đầu bếp đang dùng muỗng múc đồ ăn từ khay → <b>scooping some food</b> (scoop = múc). (A) sai: không lau (wipe). (C) sai: nồi không được rửa. (D) sai: người phụ nữ phía sau không xếp cốc." },
      { id: "L1_6", no: 6, img: "images/p1_q6.jpg",
        options: ["Some people are running on a track.", "Benches have been placed beside a track.", "Trees are being cut down.", "Spectators are filling a stadium."],
        answer: 1,
        explain: "Tranh phong cảnh: có các băng ghế đặt cạnh đường chạy → <b>Benches have been placed beside a track</b> (bị động hoàn thành mô tả trạng thái). (A) sai: không ai đang chạy. (C) sai: không có ai chặt cây. (D) sai: khán đài không có khán giả." }
    ]
  },

  P2: {
    title: "Part 2 – Question–Response (Hỏi – Đáp)",
    guide: "Bấm ▶ Nghe. Bạn nghe 1 câu hỏi và 3 câu trả lời (A)(B)(C). Chọn câu trả lời phù hợp nhất. Mẹo: nghe kỹ TỪ ĐỂ HỎI ở đầu câu (Who / When / Where / Why / How...).",
    items: [
      { id: "L2_7", no: 7, q: "Where should I put these boxes of printer paper?",
        options: ["In the supply closet, please.", "Yes, I printed it this morning.", "About twenty dollars."], answer: 0,
        explain: "Hỏi <b>Where</b> (ở đâu) → trả lời địa điểm: <i>In the supply closet</i> (trong tủ đồ dùng). (B) bẫy lặp âm print/printed. (C) trả lời giá tiền (How much)." },
      { id: "L2_8", no: 8, q: "When is the new manager starting?",
        options: ["At the main office.", "Next Monday, I believe.", "She has a lot of experience."], answer: 1,
        explain: "Hỏi <b>When</b> → thời gian: <i>Next Monday</i>. (A) trả lời Where. (C) liên quan chủ đề nhưng không trả lời thời gian." },
      { id: "L2_9", no: 9, q: "Who's in charge of ordering office supplies?",
        options: ["Ms. Park in the accounting department.", "No, it's not in order.", "Yes, we charge a small fee."], answer: 0,
        explain: "Hỏi <b>Who</b> → người/phòng ban: <i>Ms. Park in the accounting department</i>. Câu hỏi WH- không trả lời Yes/No → loại (B)(C). (C) còn bẫy âm charge." },
      { id: "L2_10", no: 10, q: "Why was the client meeting moved to Thursday?",
        options: ["In conference room B.", "Because the client's flight was delayed.", "I'll move these chairs."], answer: 1,
        explain: "Hỏi <b>Why</b> → lý do, thường bắt đầu bằng <i>Because</i>: chuyến bay của khách bị hoãn. (C) bẫy lặp từ move." },
      { id: "L2_11", no: 11, q: "How long does it take to get to the airport from here?",
        options: ["About forty minutes by taxi.", "Terminal 2.", "It's a long flight."], answer: 0,
        explain: "Hỏi <b>How long</b> → khoảng thời gian: <i>About forty minutes</i>. (B) trả lời Where. (C) bẫy lặp long + liên tưởng airport/flight." },
      { id: "L2_12", no: 12, q: "Would you like me to send you the report by e-mail?",
        options: ["Yes, that would be great.", "It was sent last year.", "A sports reporter."], answer: 0,
        explain: "<b>Would you like me to...?</b> là lời đề nghị giúp đỡ → đồng ý <i>Yes, that would be great</i>. (C) bẫy âm report/reporter." },
      { id: "L2_13", no: 13, q: "Isn't the cafeteria closed for renovations this week?",
        options: ["I'd like a sandwich.", "No, they finished the work yesterday.", "Close the door, please."], answer: 1,
        explain: "Câu hỏi phủ định <b>Isn't...?</b> trả lời như câu hỏi thường: <i>No, họ đã sửa xong hôm qua</i> (tức là căng-tin đã mở). (C) bẫy closed/close." },
      { id: "L2_14", no: 14, q: "Which bus goes to the convention center?",
        options: ["The Number 12 stops right outside.", "Yes, it's very convenient.", "The convention starts at nine."], answer: 0,
        explain: "Hỏi <b>Which bus</b> → chỉ ra xe cụ thể: <i>Số 12 dừng ngay bên ngoài</i>. (B) bẫy âm convention/convenient. (C) lặp từ convention." },
      { id: "L2_15", no: 15, q: "You've already reviewed the budget proposal, haven't you?",
        options: ["A new review site.", "Not yet, I'll do it this afternoon.", "It's on the top shelf."], answer: 1,
        explain: "Câu hỏi đuôi (<b>haven't you?</b>) → xác nhận: <i>Chưa, chiều nay tôi sẽ làm</i>. (A) bẫy lặp review." },
      { id: "L2_16", no: 16, q: "Should we hire a caterer or prepare the food ourselves?",
        options: ["Let's hire a caterer – we're too busy.", "Yes, the food was delicious.", "Higher than last year."], answer: 0,
        explain: "Câu hỏi lựa chọn <b>A or B</b> → chọn 1 phương án. Câu hỏi lựa chọn KHÔNG trả lời Yes/No → loại (B). (C) bẫy âm hire/higher." },
      { id: "L2_17", no: 17, q: "The printer on the third floor is out of ink again.",
        options: ["I'll call the maintenance office.", "On the third floor.", "Print twenty copies."], answer: 0,
        explain: "Câu trần thuật báo vấn đề → đáp lại bằng giải pháp: <i>Tôi sẽ gọi bộ phận bảo trì</i>. (B)(C) lặp từ trong câu – bẫy điển hình." },
      { id: "L2_18", no: 18, q: "How did the product launch go yesterday?",
        options: ["Better than we expected.", "Let's have lunch together.", "By express mail."], answer: 0,
        explain: "<b>How did ... go?</b> hỏi kết quả/diễn biến → <i>Tốt hơn chúng ta mong đợi</i>. (B) bẫy âm launch/lunch. (C) trả lời phương tiện (How – by...)." },
      { id: "L2_19", no: 19, q: "Can you help me set up the projector for the presentation?",
        options: ["Sure, give me five minutes.", "The project was approved.", "It's a great presentation."], answer: 0,
        explain: "Lời nhờ vả <b>Can you help me...?</b> → đồng ý <i>Sure</i>. (B) bẫy âm projector/project." },
      { id: "L2_20", no: 20, q: "Whose turn is it to lock up the store tonight?",
        options: ["Check the schedule by the register.", "Turn left at the corner.", "At around nine o'clock."], answer: 0,
        explain: "Đáp án gián tiếp – rất hay gặp: thay vì nói tên người, trả lời <i>Hãy xem lịch trực cạnh máy tính tiền</i>. (B) bẫy lặp turn." },
      { id: "L2_21", no: 21, q: "Do you know if the train to Boston is on time?",
        options: ["The board says it's delayed by ten minutes.", "I'll train the new staff.", "A round-trip ticket."], answer: 0,
        explain: "Câu hỏi gián tiếp <b>Do you know if...</b> → thông tin: bảng thông báo nói tàu trễ 10 phút. (B) bẫy đồng âm train (tàu) / train (đào tạo)." }
    ]
  },
  P3: {
    title: "Part 3 – Conversations (Hội thoại)",
    guide: "Đọc trước 3 câu hỏi (mẹo quan trọng nhất!), sau đó bấm ▶ Nghe đoạn hội thoại và trả lời. Câu hỏi lấy từ ETS 2020 – Test 1, đoạn hội thoại do web tự biên soạn.",
    sets: [
      { id: "L3_A", range: "32–34",
        script: [
          { sp: "W", t: "Tom, I just looked at last month's sales report. Sales of our paint and gardening tools have really dropped." },
          { sp: "M", t: "I noticed that too. A lot of customers are going to the new home improvement center on Route 9." },
          { sp: "W", t: "Well, why don't we put some of our power tools and paint on sale? A twenty percent discount might bring people back to our store." },
          { sp: "M", t: "Good idea. But first I should find out if our suppliers can give us a better price. I'll call our vendor right now." }
        ],
        questions: [
          { no: 32, q: "Where is the conversation most likely taking place?", options: ["At a hardware store", "At a clothing shop", "At a bakery", "At a pharmacy"], answer: 0,
            explain: "Các từ khóa <i>paint, gardening tools, power tools, home improvement</i> → cửa hàng đồ gia dụng/kim khí = <b>hardware store</b>." },
          { no: 33, q: "How do the speakers hope to increase sales?", options: ["By advertising online", "By offering a new product", "By providing free delivery", "By discounting some items"], answer: 3,
            explain: "Người nữ đề xuất <i>put some ... on sale ... a twenty percent discount</i> → <b>discounting some items</b>." },
          { no: 34, q: "What will the man do next?", options: ["Contact a vendor", "Talk to a colleague", "File some invoices", "Get some more supplies"], answer: 0,
            explain: "Câu cuối: <i>I'll call our vendor right now</i> → <b>Contact a vendor</b> (call = contact)." }
        ] },

      { id: "L3_B", range: "35–37",
        script: [
          { sp: "M", t: "Hi Sandra, you look like you're in a great mood this morning." },
          { sp: "W", t: "I am! Did you see that the town finally finished the new bicycle lane on Main Street? I rode my bike to work today." },
          { sp: "M", t: "Really? How long did it take you?" },
          { sp: "W", t: "Only fifteen minutes. When I drove, I was stuck in traffic for almost forty minutes. My commute is so much faster now." },
          { sp: "M", t: "That's great. You know, there's a cycling club that meets every Saturday in Riverside Park. You should join. They do group rides all over the region." }
        ],
        questions: [
          { no: 35, q: "What does the woman say a town recently did?", options: ["It elected a mayor.", "It fixed a train line.", "It cleaned up a community park.", "It added a bicycle lane."], answer: 3,
            explain: "<i>the town finally finished the new bicycle lane</i> → thị trấn vừa làm thêm <b>làn xe đạp</b>." },
          { no: 36, q: "Why is the woman pleased about a change?", options: ["Her monthly bills are lower.", "Her commute is quicker.", "Recycling is easier.", "A neighborhood looks nicer."], answer: 1,
            explain: "<i>Only fifteen minutes ... My commute is so much faster now</i> → quãng đường đi làm nhanh hơn = <b>quicker</b> (paraphrase của faster)." },
          { no: 37, q: "What does the man suggest the woman do?", options: ["Join a club", "Enter a competition", "Check an agenda", "Post a review"], answer: 0,
            explain: "<i>there's a cycling club ... You should join</i> → gợi ý <b>Join a club</b>. Câu hỏi 'suggest' → nghe các cụm You should / Why don't you." }
        ] },

      { id: "L3_C", range: "38–40",
        script: [
          { sp: "M", t: "Hello, this is Daniel Ortiz calling from Bryce and Lane Architects. May I speak to Ms. Emily Chen?" },
          { sp: "W", t: "This is Emily speaking." },
          { sp: "M", t: "Ms. Chen, we received your application for the junior designer position, and we were very impressed with your portfolio. We'd like to invite you for an interview next Tuesday at ten A.M. Would that work for you?" },
          { sp: "W", t: "Yes, Tuesday at ten is perfect. Thank you! Is your office in the downtown area?" },
          { sp: "M", t: "We actually moved to a new building last month, so the address online is out of date. I'll e-mail you directions to our new office this afternoon." }
        ],
        questions: [
          { no: 38, q: "What type of company does the man work for?", options: ["An architectural firm", "An engineering firm", "A construction company", "An electronics manufacturer"], answer: 0,
            explain: "Người nam giới thiệu <i>Bryce and Lane Architects</i> → <b>công ty kiến trúc</b>." },
          { no: 39, q: "What is the purpose of the telephone call?", options: ["To cancel an order", "To arrange an interview", "To ask about a policy", "To confirm a reservation"], answer: 1,
            explain: "<i>We'd like to invite you for an interview next Tuesday</i> → mục đích là <b>sắp xếp buổi phỏng vấn</b>." },
          { no: 40, q: "What will be sent to the woman?", options: ["A magazine article", "A warranty", "Directions to a location", "Instructions for refunds"], answer: 2,
            explain: "<i>I'll e-mail you directions to our new office</i> → <b>chỉ đường đến địa điểm</b>." }
        ] },

      { id: "L3_D", range: "44–46",
        script: [
          { sp: "W", t: "Hi, I'd like to borrow these three books, but the computer says my library card has expired." },
          { sp: "M", t: "Let me check. Yes, library cards need to be renewed every two years. It only takes a few minutes, though." },
          { sp: "W", t: "Oh, good. Do I need to bring anything?" },
          { sp: "M", t: "Just a photo I.D. with your current address. Have a seat over there, and I'll prepare the renewal forms for you to sign." }
        ],
        questions: [
          { no: 44, q: "Where are the speakers?", options: ["At a department store", "At a medical clinic", "At a library", "At a bank"], answer: 2,
            explain: "<i>borrow these three books ... library card</i> → đang ở <b>thư viện</b>." },
          { no: 45, q: "What is the woman trying to do?", options: ["Pick up a prescription", "Join a rewards program", "Make a deposit", "Borrow a book"], answer: 3,
            explain: "Câu đầu tiên: <i>I'd like to borrow these three books</i> → <b>Borrow a book</b>. Thông tin ở câu đầu thường là đáp án câu hỏi đầu tiên/ thứ hai." },
          { no: 46, q: "What will the man do next?", options: ["Speak to a manager", "Prepare some forms", "Refund a purchase", "Upgrade some software"], answer: 1,
            explain: "<i>I'll prepare the renewal forms for you to sign</i> → <b>Prepare some forms</b>." }
        ] },

      { id: "L3_E", range: "62–64", graphicTitle: "Menu Options",
        graphic: "<table class='g-table'><tr><th colspan='2'>Menu Options</th></tr><tr><td>Stuffed Eggplant</td><td>$6 per person</td></tr><tr><td>Vegetable Pasta</td><td>$8 per person</td></tr><tr><td>Roast Chicken</td><td>$10 per person</td></tr><tr><td>Baked Salmon</td><td>$12 per person</td></tr></table>",
        script: [
          { sp: "M", t: "Linda, we need to finalize the menu for Mr. Harrison's retirement dinner. He's worked here for thirty years, so we want it to be special." },
          { sp: "W", t: "I agree. I was thinking about the baked salmon, but our budget is only ten dollars per person." },
          { sp: "M", t: "Then the salmon is too expensive. And I remember that Mr. Harrison is a vegetarian, so the chicken won't work either." },
          { sp: "W", t: "Right. The vegetable pasta is more filling than the eggplant, so let's go with that. I'll call the hotel now to confirm our reservation for the banquet room." }
        ],
        questions: [
          { no: 62, q: "What are the speakers preparing for?", options: ["A job fair", "A client visit", "A training session", "A retirement dinner"], answer: 3,
            explain: "<i>the menu for Mr. Harrison's retirement dinner</i> → <b>tiệc nghỉ hưu</b>." },
          { no: 63, q: "Look at the graphic. How much will the speakers most likely spend per person?", options: ["$6", "$8", "$10", "$12"], answer: 1,
            explain: "Câu hỏi biểu đồ: họ loại salmon (vượt ngân sách $10), loại chicken (ông ấy ăn chay), rồi chọn <i>vegetable pasta</i> → nhìn bảng: <b>$8</b>. Mẹo: đề KHÔNG nói con số, phải đối chiếu tên món với bảng." },
          { no: 64, q: "What does the woman say she will do next?", options: ["Prepare an itinerary", "Buy some train passes", "Visit some restaurants", "Confirm a hotel reservation"], answer: 3,
            explain: "<i>I'll call the hotel now to confirm our reservation</i> → <b>Confirm a hotel reservation</b>." }
        ] },

      { id: "L3_F", range: "65–67", graphicTitle: "Cleaning Microscope Lenses",
        graphic: "<div class='g-steps'><div><b>Step 1</b><br>Prepare solution<br><small>(5% soap)</small></div><div><b>Step 2</b><br>Prepare cotton swab</div><div><b>Step 3</b><br>Wipe surface in circle</div><div><b>Step 4</b><br>Let air-dry</div></div>",
        script: [
          { sp: "W", t: "Dr. Patel, do you have a minute? I'd like your advice about cleaning the microscope lenses." },
          { sp: "M", t: "Of course. Is there a problem?" },
          { sp: "W", t: "I followed the procedure, but there are still small fibers on the lenses. I think it happens when I prepare the cotton swab." },
          { sp: "M", t: "Ah, you need to twist the cotton tightly around the stick. If it's loose, fibers come off on the glass." },
          { sp: "W", t: "That makes sense. I'll post some instructions next to the microscopes so that the other lab assistants know, too." }
        ],
        questions: [
          { no: 65, q: "Why does the woman want to talk to the man?", options: ["To ask for some advice", "To discuss a complaint", "To explain a schedule change", "To decline an invitation"], answer: 0,
            explain: "<i>I'd like your advice about cleaning the microscope lenses</i> → <b>xin lời khuyên</b>." },
          { no: 66, q: "Look at the graphic. Which step in the procedure does the woman mention?", options: ["Step 1", "Step 2", "Step 3", "Step 4"], answer: 1,
            explain: "<i>it happens when I prepare the cotton swab</i> → đối chiếu hình: Prepare cotton swab = <b>Step 2</b>." },
          { no: 67, q: "What does the woman say she will do?", options: ["Post some instructions", "Put away some equipment", "Write a report", "Forward an e-mail"], answer: 0,
            explain: "<i>I'll post some instructions next to the microscopes</i> → <b>Post some instructions</b>." }
        ] },

      { id: "L3_G", range: "68–70", graphicTitle: "Sales (in thousands)",
        graphic: "<div class='g-bars'><div class='bar' style='height:36%'><span>18</span></div><div class='bar' style='height:70%'><span>35</span></div><div class='bar' style='height:54%'><span>27</span></div></div><div class='g-bars-x'><span>Jan</span><span>Feb</span><span>Mar</span></div>",
        script: [
          { sp: "W", t: "Mark, I was reviewing the first-quarter numbers for our car parts. In one month, sales were nearly double January's. Do you know why sales were so high that month?" },
          { sp: "M", t: "Yes, that was when the big snowstorm hit. A lot of auto repair shops ordered extra tires and batteries from us." },
          { sp: "W", t: "I see. Sales went down again the next month, though. What's our plan?" },
          { sp: "M", t: "We're launching a new marketing campaign this month. We'll send online ads directly to repair shops across the region." }
        ],
        questions: [
          { no: 68, q: "Where do the speakers most likely work?", options: ["At a hardware store", "At a driving school", "At an automotive supply company", "At an international shipping company"], answer: 2,
            explain: "<i>car parts ... auto repair shops ordered extra tires and batteries from us</i> → công ty <b>cung cấp phụ tùng ô tô</b>." },
          { no: 69, q: "Look at the graphic. Which month's sales figures does the woman ask about?", options: ["January", "February", "March", "April"], answer: 1,
            explain: "Doanh số <i>nearly double January's</i> (gần gấp đôi tháng 1 = 18) → 35 nghìn = <b>February</b>." },
          { no: 70, q: "What does the man say they will do this month?", options: ["Launch a new marketing campaign", "Offer a discount for bulk purchases", "Hire a consultant", "Increase production"], answer: 0,
            explain: "<i>We're launching a new marketing campaign this month</i> → đáp án (A)." }
        ] }
    ]
  },
  P4: {
    title: "Part 4 – Talks (Độc thoại / Thông báo)",
    guide: "Một người nói duy nhất (thông báo, tin nhắn thoại, quảng cáo, bản tin...). Đọc trước câu hỏi, gạch chân từ khóa, rồi bấm ▶ Nghe.",
    sets: [
      { id: "L4_A", range: "71–73",
        script: [
          { sp: "N", t: "Good afternoon, everyone. Before we open for dinner service, I have a quick announcement. This Saturday, our restaurant is holding its annual company picnic at Lakeview Park, and all staff members and their families are invited. We'll have games, live music, and of course plenty of food. Please note that the weather forecast says it will be quite cold and windy by the lake, so I suggest that you wear warm clothing. If you plan to come, please write your name on the list by the kitchen door by Thursday." }
        ],
        questions: [
          { no: 71, q: "According to the speaker, what will take place on Saturday?", options: ["A retirement party", "A holiday parade", "A business workshop", "A company picnic"], answer: 3,
            explain: "<i>This Saturday, our restaurant is holding its annual company picnic</i> → <b>A company picnic</b>." },
          { no: 72, q: "Where do the listeners work?", options: ["At a bank", "At an amusement park", "At a restaurant", "At a police station"], answer: 2,
            explain: "<i>Before we open for dinner service ... our restaurant</i> → làm ở <b>nhà hàng</b>. Bẫy: 'park' trong Lakeview Park ≠ amusement park." },
          { no: 73, q: "What does the speaker suggest that the listeners do?", options: ["Wear warm clothing", "Use public transportation", "Pack a lunch", "Bring identification"], answer: 0,
            explain: "<i>I suggest that you wear warm clothing</i> → (A)." }
        ] },

      { id: "L4_B", range: "77–79",
        script: [
          { sp: "N", t: "Attention, warehouse staff. As you know, we installed a new conveyor belt over the weekend to move packages from the loading dock to the sorting area. It looks similar to the old one, but there's one key difference: the new belt runs almost twice as fast. That means boxes will reach your stations much more quickly, so please stay alert. For safety reasons, every employee must watch a ten-minute training video before operating the new belt. The video is available in the break room, and your supervisor will confirm that you've seen it." }
        ],
        questions: [
          { no: 77, q: "What is the speaker mainly discussing?", options: ["A computer program", "A conveyor belt", "A storage space", "A cooling fan"], answer: 1,
            explain: "Chủ đề xuyên suốt: <i>a new conveyor belt</i> → băng chuyền." },
          { no: 78, q: "What key difference does the speaker point out?", options: ["Some machinery will run faster.", "Some alarms are more sensitive.", "A password has been changed.", "A time sheet is online."], answer: 0,
            explain: "<i>one key difference: the new belt runs almost twice as fast</i> → máy chạy nhanh hơn = (A)." },
          { no: 79, q: "What does the speaker say the listeners must do?", options: ["Speak with a supervisor", "Sign a document", "Watch a video", "Work extra hours"], answer: 2,
            explain: "<i>every employee must watch a ten-minute training video</i> → <b>Watch a video</b>. Bẫy: có nhắc supervisor nhưng chỉ để xác nhận." }
        ] },

      { id: "L4_C", range: "83–85",
        script: [
          { sp: "N", t: "Are you interested in the latest news from the world of technology? Then pick up this month's issue of Tech Now magazine. This special issue is all about women in technology, featuring interviews with some of the industry's most inspiring leaders. Our cover story is about Erika Cliffton, who founded the software company Brightpath just five years ago and now employs over two thousand people. And this week only, everyone who signs up for a one-year subscription will receive a free leather laptop case. Visit our Web site to subscribe today!" }
        ],
        questions: [
          { no: 83, q: "According to the speaker, what is special about this month's issue of Tech Now?", options: ["It is free for university students.", "It is about women in technology.", "It is the magazine's first issue.", "It has a reader survey."], answer: 1,
            explain: "<i>This special issue is all about women in technology</i> → (B)." },
          { no: 84, q: "Who is Erika Cliffton?", options: ["A company's founder", "A journalist", "An athlete", "A financial consultant"], answer: 0,
            explain: "<i>Erika Cliffton, who founded the software company Brightpath</i> → founded → <b>founder</b> (người sáng lập)." },
          { no: 85, q: "What does the magazine offer this week with a subscription?", options: ["A laptop case", "An umbrella", "Access to job listings", "A discount coupon for a store"], answer: 0,
            explain: "<i>will receive a free leather laptop case</i> → (A)." }
        ] },

      { id: "L4_D", range: "95–97", graphicTitle: "Job-Seeker Workshops",
        graphic: "<table class='g-table'><tr><th colspan='2'>Job-Seeker Workshops</th></tr><tr><td>June 3</td><td>Research job market</td></tr><tr><td>June 10</td><td>Dress for success</td></tr><tr><td>June 17</td><td>Practice interviews</td></tr><tr><td>June 24</td><td>After the interview</td></tr></table>",
        script: [
          { sp: "N", t: "Welcome back to our job-seeker workshop series at the community center. Last week we talked about how to dress for success. Today's session is all about practicing interviews. First, I'll go over the ten questions that employers ask most often. Then, after a short break, you'll participate in group work: you'll split into groups of three and take turns playing the interviewer, the candidate, and the observer. Oh, and one more thing – please remember to write your name on the sign-in sheet by the door. The community center needs it to keep funding these free workshops." }
        ],
        questions: [
          { no: 95, q: "Look at the graphic. On which date is the talk being given?", options: ["June 3", "June 10", "June 17", "June 24"], answer: 2,
            explain: "<i>Today's session is all about practicing interviews</i> → Practice interviews = <b>June 17</b>. (Tuần trước là Dress for success – June 10 – bẫy!)" },
          { no: 96, q: "What will the listeners do after the break?", options: ["Answer survey questions", "Participate in group work", "Review some résumés", "Watch a video"], answer: 1,
            explain: "<i>after a short break, you'll participate in group work</i> → (B)." },
          { no: 97, q: "What does the speaker remind the listeners about?", options: ["Some research questions", "Some schedule changes", "A payment method", "A sign-in sheet"], answer: 3,
            explain: "<i>please remember to write your name on the sign-in sheet</i> → (D)." }
        ] },

      { id: "L4_E", range: "98–100", graphicTitle: "Community Garden",
        graphic: "<div class='g-garden'><div class='plot p1'>Plot 1</div><div class='plot p2'>Plot 2</div><div class='plot pic'>Picnic Area</div><div class='plot p4'>Plot 4</div><div class='plot p3'>Plot 3</div><div class='plot tool'>Toolshed</div><div class='ent'>Entrance</div></div>",
        script: [
          { sp: "N", t: "Hi everyone, and thanks for volunteering at the Elmwood Community Garden. I'm Maria Lopez, the project coordinator. Let me explain today's plan. We'll be planting tomatoes in Plot 1 and peppers in Plot 4. The herbs, like basil and mint, will go in the plot right next to the toolshed, because they need to be watered often and the hose is kept there. Finally, I have some good news. A local hardware store has donated wood, so this Saturday I'll be installing a fence around the whole garden to keep out rabbits. Anyone who wants to help is welcome." }
        ],
        questions: [
          { no: 98, q: "Who is the speaker?", options: ["A security guard", "A project coordinator", "A course instructor", "A news journalist"], answer: 1,
            explain: "<i>I'm Maria Lopez, the project coordinator</i> → (B)." },
          { no: 99, q: "Look at the graphic. Where will herbs be planted?", options: ["Plot 1", "Plot 2", "Plot 3", "Plot 4"], answer: 2,
            explain: "<i>the plot right next to the toolshed</i> → trên sơ đồ, ô sát Toolshed là <b>Plot 3</b>." },
          { no: 100, q: "What does the speaker plan to do on Saturday?", options: ["Lead a tour", "Attend a picnic", "Take some photographs", "Install a fence"], answer: 3,
            explain: "<i>this Saturday I'll be installing a fence</i> → (D)." }
        ] }
    ]
  }
};
// ================= READING =================
function p5(no, q, o, a, e) { return { no: no, q: q, options: o, answer: a, explain: e }; }
TESTS.reading = {
  P5: {
    title: "Part 5 – Incomplete Sentences (Điền vào câu) – 30 câu ETS 2020 Test 1",
    guide: "Chọn từ/cụm từ đúng điền vào chỗ trống. Thời gian khuyến nghị: ~20 giây/câu. Xác định loại câu hỏi: TỪ LOẠI – NGỮ PHÁP – TỪ VỰNG.",
    items: [
      p5(101, "Departmental restructuring will be discussed at the ------- monthly meeting.", ["next", "always", "soon", "like"], 0, "Cần tính từ đứng giữa <i>the</i> và cụm danh từ <i>monthly meeting</i> → <b>next</b> (cuộc họp tháng tới). always/soon là trạng từ, like là giới từ."),
      p5(102, "To keep ------- park beautiful, please place your nonrecyclables in the available trash cans.", ["our", "we", "us", "ours"], 0, "Trước danh từ <i>park</i> cần <b>tính từ sở hữu</b> → <b>our</b>. we (chủ ngữ), us (tân ngữ), ours (đại từ sở hữu) không đứng trước danh từ."),
      p5(103, "Mr. Hardin ------- additional images of the office building he is interested in leasing.", ["informed", "asked", "advised", "requested"], 3, "<b>request + something</b> (yêu cầu cái gì). inform/advise/ask thường cần tân ngữ chỉ NGƯỜI (inform sb, advise sb, ask sb for sth)."),
      p5(104, "A team of agricultural experts will be brought ------- to try to improve crop harvests.", ["because", "either", "between", "together"], 3, "Cụm <b>bring together</b> = tập hợp lại. because (liên từ), either (either...or), between (giữa 2 thứ) không hợp."),
      p5(105, "The board of Galaxipharm ------- Mr. Kwon's successor at yesterday's meeting.", ["named", "granted", "founded", "proved"], 0, "<b>name sb (as) successor</b> = bổ nhiệm/chỉ định người kế nhiệm. granted = cấp, founded = thành lập, proved = chứng minh."),
      p5(106, "If your parking permit is damaged, bring it to the entrance station for a -------.", ["replacement", "replacing", "replace", "replaces"], 0, "Sau mạo từ <i>a</i> cần <b>danh từ</b> → <b>replacement</b> (sự thay thế/ thẻ thay thế)."),
      p5(107, "Mr. Ahmad decided to reserve a private room for the awards dinner ------- the restaurant was noisy.", ["rather than", "in case", "such as", "unless"], 1, "Phía sau là mệnh đề (S + V) → cần liên từ. Nghĩa: đặt phòng riêng <b>phòng khi</b> nhà hàng ồn → <b>in case</b>. unless = trừ khi (sai nghĩa); rather than, such as không nối mệnh đề."),
      p5(108, "Ms. Jones has provided a ------- estimate of the costs of expanding distribution statewide.", ["conserve", "conserves", "conservative", "conservatively"], 2, "Giữa <i>a</i> và danh từ <i>estimate</i> cần <b>tính từ</b> → <b>conservative</b> (ước tính thận trọng)."),
      p5(109, "Each quarter, Acaba Exports sets ------- sales goals for its staff.", ["compact", "wealthy", "faithful", "realistic"], 3, "Collocation: <b>realistic goals</b> = mục tiêu thực tế. compact = gọn nhẹ, wealthy = giàu có, faithful = trung thành."),
      p5(110, "Ms. Garcia was delighted to receive ------- that her company soon will be featured in the In Town Times magazine.", ["notify", "notification", "notifying", "notifies"], 1, "Sau động từ <i>receive</i> cần <b>danh từ</b> làm tân ngữ → <b>notification</b> (thông báo)."),
      p5(111, "Children under five years of age are eligible ------- free vision tests.", ["over", "down", "for", "out"], 2, "Cấu trúc cố định: <b>be eligible for + N</b> (đủ điều kiện nhận...). Lưu ý: be eligible to + V."),
      p5(112, "Drivers on the Partan Expressway are reminded to drive ------- throughout July because of the ongoing construction work.", ["caution", "cautiously", "cautious", "cautiousness"], 1, "Bổ nghĩa cho động từ <i>drive</i> cần <b>trạng từ</b> → <b>cautiously</b> (lái xe thận trọng)."),
      p5(113, "The committee will resume its weekly meetings ------- Ms. Cheon returns from Scotland on September 17.", ["that", "once", "as well", "then"], 1, "Nối 2 mệnh đề, nghĩa thời gian: <b>once</b> = một khi/ngay khi. then, as well là trạng từ không nối mệnh đề."),
      p5(114, "The ------- initiative aims to provide public transportation for commuters living in the outer suburbs.", ["proposed", "proposing", "proposal", "propose"], 0, "Cần tính từ trước danh từ <i>initiative</i>. Sáng kiến <b>được đề xuất</b> (nghĩa bị động) → phân từ II <b>proposed</b>."),
      p5(115, "Yesterday's storm ------- interrupted the services of the Duddula, Inc., satellite communications system.", ["annually", "anytime", "whenever", "temporarily"], 3, "Trạng từ đứng trước động từ quá khứ <i>interrupted</i>: cơn bão hôm qua <b>tạm thời</b> làm gián đoạn → <b>temporarily</b>. annually (hằng năm) mâu thuẫn với Yesterday's."),
      p5(116, "Even though Cabrera Pictures and Marcella Images make very different films, ------- are successful movie studios.", ["several", "everybody", "some", "both"], 3, "Chỉ 2 công ty → dùng <b>both</b> (cả hai). everybody dùng cho người và đi với động từ số ít."),
      p5(117, "------- of tasks can make a manager's job easier and help other employees learn new skills.", ["Reputation", "Foundation", "Delegation", "Permission"], 2, "<b>Delegation of tasks</b> = sự giao/ủy thác công việc → giúp quản lý nhẹ việc và nhân viên học kỹ năng mới."),
      p5(118, "Proceeds from the sale of Delcrest Corporation were equally ------- among the founder's three daughters.", ["divisions", "dividing", "divide", "divided"], 3, "Cấu trúc bị động <i>were (equally) + V3</i>: tiền <b>được chia</b> đều → <b>divided</b>."),
      p5(119, "------- higher than average ticket prices, every performance of Aiden North's new play is sold out for the next six months.", ["Throughout", "Except for", "Despite", "Prior to"], 2, "Quan hệ tương phản: giá vé cao <b>nhưng</b> vẫn bán hết → <b>Despite + N</b> (mặc dù)."),
      p5(120, "Ricardo Sosa, the executive chef at Restaurant Ninal, responds to guests' suggestions -------.", ["respect", "respects", "respectfully", "respected"], 2, "Câu đã đủ thành phần (S + V + O), vị trí cuối câu bổ nghĩa động từ <i>responds</i> → <b>trạng từ respectfully</b>."),
      p5(121, "Mr. Koster is negotiating the ------- of the new contract with Arban, Inc.", ["scope", "turn", "grip", "drive"], 0, "<b>the scope of the contract</b> = phạm vi hợp đồng. Từ vựng collocation hay gặp."),
      p5(122, "The equipment-use guidelines ------- on our internal corporate Web site.", ["may find", "can be found", "have found", "have to find"], 1, "Chủ ngữ là vật (<i>guidelines</i>) và sau chỗ trống không có tân ngữ → <b>bị động</b>: <b>can be found</b>."),
      p5(123, "Professor Han created spreadsheets to calculate the farm's irrigation needs -------.", ["dominantly", "precisely", "relatively", "widely"], 1, "Tính toán <b>một cách chính xác</b> → <b>precisely</b>. Collocation: calculate precisely."),
      p5(124, "For hiring purposes, five years of professional experience is ------- to having achieved certification.", ["reasonable", "appropriate", "equivalent", "significant"], 2, "Cấu trúc <b>be equivalent to</b> = tương đương với. Gợi ý: giới từ <i>to</i> phía sau."),
      p5(125, "South Regent Aviation is adopting measures to reduce fuel expenses by ------- cargo loads.", ["light", "lighten", "lightly", "lightening"], 3, "Sau giới từ <i>by</i> cần <b>V-ing</b>; lại có tân ngữ <i>cargo loads</i> → <b>lightening</b> (làm nhẹ bớt)."),
      p5(126, "------- the most challenging aspect of accepting a new position is negotiating a salary that is both fair and satisfying.", ["Perhaps", "Outside", "Every", "While"], 0, "Câu đã có chủ ngữ + động từ đầy đủ → cần trạng từ đầu câu: <b>Perhaps</b> (có lẽ)."),
      p5(127, "Complaints about its new line of kitchen appliances led Loxevo, Inc., to adopt higher ------- for assessing quality.", ["standards", "features", "risks", "institutions"], 0, "<b>adopt higher standards</b> = áp dụng tiêu chuẩn cao hơn (để đánh giá chất lượng)."),
      p5(128, "The chief engineer noted that constructing another bridge would be more ------- than repairing the existing structure.", ["economy", "economics", "economically", "economical"], 3, "Sau <i>would be more</i> (so sánh hơn với động từ to be) cần <b>tính từ</b> → <b>economical</b> (tiết kiệm). Phân biệt economic (thuộc kinh tế)."),
      p5(129, "Jansen Bus Company drivers are expected to complete regular trainings ------- maintaining their state licenses.", ["in addition to", "according to", "inside", "within"], 0, "Sau chỗ trống là V-ing → giới từ. Nghĩa: hoàn thành đào tạo <b>ngoài việc</b> duy trì bằng lái → <b>in addition to</b>."),
      p5(130, "Ms. DeSoto ------- all employees to come to last week's budget meeting even though only officers were obligated to attend.", ["to have urged", "had urged", "will have urged", "was urged"], 1, "Cần động từ chính ở dạng chủ động (có tân ngữ <i>all employees</i>), thời quá khứ (last week) → <b>had urged</b>. was urged là bị động (sai)."),
    ]
  },
  P6: {
    title: "Part 6 – Text Completion (Điền vào đoạn văn)",
    guide: "Mỗi đoạn văn có 4 chỗ trống. Một chỗ yêu cầu chọn CẢ CÂU phù hợp ngữ cảnh. Đọc cả câu trước & sau chỗ trống để chọn thì, từ nối.",
    sets: [
      { id: "R6_A", range: "131–134", type: "E-mail",
        passage: "<p><b>To:</b> All Staff<br><b>From:</b> Facilities Department<br><b>Subject:</b> Parking garage repairs<br><b>Date:</b> March 2</p><p>Dear employees,</p><p>Please be aware that the east entrance of the parking garage will be closed from March 9 to March 13. During this time, workers will ---(131)--- the damaged concrete on the ramp. Employees who normally use the east entrance should enter through the west gate on Hill Street ---(132)---. ---(133)---. We expect the work to be finished on schedule; ---(134)---, any delays will be posted on the company intranet.</p><p>Thank you for your patience.</p>",
        questions: [
          { no: 131, q: "(131)", options: ["repair", "repaired", "repairing", "be repaired"], answer: 0, explain: "Sau động từ khuyết thiếu <i>will</i> cần V nguyên mẫu, chủ ngữ là <i>workers</i> (người làm) → chủ động <b>repair</b>." },
          { no: 132, q: "(132)", options: ["instead", "besides", "already", "yet"], answer: 0, explain: "Đi cổng phía tây <b>thay vào đó</b> (thay cho cổng đông) → <b>instead</b>." },
          { no: 133, q: "(133) Chọn câu phù hợp nhất", options: ["The garage was built ten years ago.", "Please allow extra time, as this entrance may be crowded.", "Our cafeteria will offer new menu items.", "Thank you for attending the safety training."], answer: 1, explain: "Câu trước nói chuyển sang dùng cổng phía tây → hợp logic: <b>hãy dành thêm thời gian vì cổng này có thể đông</b>. Các câu khác lạc chủ đề." },
          { no: 134, q: "(134)", options: ["however", "therefore", "for example", "similarly"], answer: 0, explain: "Mong xong đúng hạn; <b>tuy nhiên</b> nếu trễ sẽ thông báo → quan hệ tương phản <b>however</b>." }
        ] },
      { id: "R6_B", range: "135–138", type: "Advertisement",
        passage: "<p><b>Grand Opening at Fresh Market Grocers!</b></p><p>Fresh Market Grocers is ---(135)--- to announce the opening of our newest location at 420 Maple Avenue on Saturday, May 6. To celebrate, the first 100 customers will receive a free reusable shopping bag. ---(136)---. Our store features a full bakery, an organic produce section, and a deli that prepares ---(137)--- sandwiches every morning. Members of our rewards program will also earn double points on all purchases ---(138)--- the entire opening weekend.</p>",
        questions: [
          { no: 135, q: "(135)", options: ["please", "pleased", "pleasing", "pleasure"], answer: 1, explain: "Cấu trúc <b>be pleased to + V</b> = hân hạnh/vui mừng được..." },
          { no: 136, q: "(136) Chọn câu phù hợp nhất", options: ["In addition, free samples will be offered throughout the day.", "Unfortunately, the store will be closed for repairs.", "The position requires two years of experience.", "Please return the bag within 30 days."], answer: 0, explain: "Đang liệt kê ưu đãi khai trương (túi miễn phí) → <b>Ngoài ra, sẽ phát mẫu thử miễn phí cả ngày</b>. Từ nối <i>In addition</i> là dấu hiệu bổ sung." },
          { no: 137, q: "(137)", options: ["freshly", "fresh", "freshness", "freshen"], answer: 1, explain: "Trước danh từ <i>sandwiches</i> cần tính từ → <b>fresh</b>." },
          { no: 138, q: "(138)", options: ["during", "while", "since", "among"], answer: 0, explain: "Trước cụm danh từ <i>the entire opening weekend</i> → giới từ <b>during</b> (trong suốt). while + mệnh đề." }
        ] }
    ]
  },

  P7: {
    title: "Part 7 – Reading Comprehension (Đọc hiểu)",
    guide: "Đọc câu hỏi trước, xác định từ khóa rồi tìm (scan) trong bài. Đáp án thường là PARAPHRASE (diễn đạt lại) của thông tin trong bài.",
    sets: [
      { id: "R7_A", range: "147–148", type: "Notice",
        passage: "<p><b>NOTICE TO ALL TENANTS – Westbrook Apartments</b></p><p>The building's water will be shut off on Tuesday, October 14, from 9:00 A.M. to 1:00 P.M. so that plumbers can replace the main water pipe. We recommend that residents store some bottled water before Tuesday. Please also make sure all faucets are turned off to prevent flooding when service is restored. Questions may be directed to the management office at 555-0192.</p>",
        questions: [
          { no: 147, q: "What is the purpose of the notice?", options: ["To announce a rent increase", "To inform residents of a temporary service interruption", "To introduce a new building manager", "To request payment for repairs"], answer: 1, explain: "Thông báo cắt nước 4 tiếng để thay ống → <b>gián đoạn dịch vụ tạm thời</b> (paraphrase của water will be shut off)." },
          { no: 148, q: "What are residents asked to do?", options: ["Call the plumbers directly", "Leave their apartments", "Turn off their faucets", "Move their cars"], answer: 2, explain: "<i>make sure all faucets are turned off</i> → (C)." }
        ] },
      { id: "R7_B", range: "149–150", type: "Text-message chain",
        passage: "<div class='chat'><p><b>Kevin Wu [10:12 A.M.]</b> Hi Amy, are you still at the printing shop?</p><p><b>Amy Ross [10:13 A.M.]</b> Yes, I'm picking up the brochures for the trade show now.</p><p><b>Kevin Wu [10:14 A.M.]</b> Great. Could you also ask them for 200 extra business cards for Mr. Lee? He ran out yesterday.</p><p><b>Amy Ross [10:16 A.M.]</b> They say they can't do it today. Their machine is busy until tomorrow.</p><p><b>Kevin Wu [10:17 A.M.]</b> That's fine. The trade show isn't until Friday.</p></div>",
        questions: [
          { no: 149, q: "Why did Mr. Wu contact Ms. Ross?", options: ["To change a meeting time", "To ask her to place an additional order", "To complain about some brochures", "To invite her to a trade show"], answer: 1, explain: "Ông Wu nhờ đặt thêm 200 danh thiếp → <b>đặt một đơn hàng bổ sung</b>." },
          { no: 150, q: "At 10:17 A.M., what does Mr. Wu mean when he writes, 'That's fine'?", options: ["He likes the brochure design.", "He will go to the shop himself.", "A delay will not cause a problem.", "The price is acceptable."], answer: 2, explain: "Câu hỏi ý định (intention): xưởng không làm kịp hôm nay, nhưng hội chợ đến thứ Sáu mới diễn ra → <b>việc chậm trễ không gây vấn đề</b>." }
        ] },
      { id: "R7_C", range: "151–153", type: "Article",
        passage: "<p><b>Local Bakery Expands to Second Location</b></p><p>RIVERTON (June 2) – Sweet Crumbs Bakery, a family-owned business known for its sourdough bread, will open a second shop on Harbor Street next month. Owner Lucia Bianchi started the bakery in her home kitchen eight years ago, selling bread at weekend farmers' markets. — [1] — Her first shop on Elm Road opened in 2019 and quickly became popular.</p><p>“We often had lines out the door,” said Ms. Bianchi. “Customers asked us for more seating and longer hours.” — [2] — The new Harbor Street shop will have a café area with 40 seats and will stay open until 9 P.M. — [3] — Sweet Crumbs is currently hiring twelve new employees, including two experienced bakers. — [4] —</p>",
        questions: [
          { no: 151, q: "What is indicated about Ms. Bianchi?", options: ["She worked at a large bakery chain.", "She first sold her products at markets.", "She recently moved to Riverton.", "She plans to sell the Elm Road shop."], answer: 1, explain: "<i>selling bread at weekend farmers' markets</i> → ban đầu bán ở <b>chợ</b> (markets)." },
          { no: 152, q: "Why is the bakery opening a new location?", options: ["Its first shop is closing.", "Rent on Elm Road increased.", "It needs to meet customer demand.", "It wants to sell coffee only."], answer: 2, explain: "Khách xếp hàng dài, muốn thêm chỗ ngồi & giờ mở cửa → mở chi nhánh để <b>đáp ứng nhu cầu khách hàng</b>." },
          { no: 153, q: "In which of the positions marked [1], [2], [3], and [4] does the following sentence best belong? 'Interested applicants can apply on the bakery's Web site.'", options: ["[1]", "[2]", "[3]", "[4]"], answer: 3, explain: "Câu nói về ứng viên nộp đơn → đặt ngay sau câu <i>is currently hiring twelve new employees</i> → vị trí <b>[4]</b>." }
        ] },
      { id: "R7_D", range: "176–180", type: "E-mail + Invoice (Double passage)",
        passage: "<p><b>INVOICE – Brightline Office Supply</b><br>Customer: Hanover Legal Group &nbsp; | &nbsp; Invoice #: 7731 &nbsp; | &nbsp; Date: April 3</p><table class='g-table'><tr><th>Item</th><th>Qty</th><th>Price</th></tr><tr><td>Printer paper (box)</td><td>10</td><td>$250</td></tr><tr><td>Black ink cartridges</td><td>6</td><td>$180</td></tr><tr><td>Desk chairs</td><td>4</td><td>$600</td></tr><tr><td>Delivery</td><td>–</td><td>$0 (orders over $500)</td></tr><tr><td><b>Total</b></td><td></td><td><b>$1,030</b></td></tr></table><hr><p><b>To:</b> orders@brightline.com<br><b>From:</b> j.morris@hanoverlegal.com<br><b>Date:</b> April 5<br><b>Subject:</b> Invoice #7731</p><p>Hello,</p><p>We received our order yesterday, thank you. However, we ordered <b>three</b> desk chairs, not four, and the extra chair is still in its box. Could you please arrange for it to be picked up and correct our invoice? Also, two of the ink cartridges were damaged during delivery. I would appreciate replacements rather than a refund, since we use these cartridges every day.</p><p>Best regards,<br>Janet Morris, Office Manager</p>",
        questions: [
          { no: 176, q: "What is suggested about Hanover Legal Group's order?", options: ["It was delivered free of charge.", "It was paid for in advance.", "It arrived later than expected.", "It was placed by phone."], answer: 0, explain: "Hóa đơn: Delivery $0 (đơn trên $500); tổng $1,030 → <b>giao hàng miễn phí</b>. Câu hỏi suy luận (suggested)." },
          { no: 177, q: "When did Ms. Morris receive the order?", options: ["April 3", "April 4", "April 5", "April 6"], answer: 1, explain: "Email gửi ngày April 5, viết <i>We received our order yesterday</i> → <b>April 4</b>. Câu hỏi kết hợp thông tin." },
          { no: 178, q: "How much should be removed from the invoice for the chair?", options: ["$60", "$100", "$150", "$600"], answer: 2, explain: "4 ghế = $600 → mỗi ghế $150. Thừa 1 ghế → trừ <b>$150</b>. Câu hỏi liên kết 2 văn bản (double passage)." },
          { no: 179, q: "What problem does Ms. Morris mention?", options: ["Some paper was the wrong size.", "Some items were damaged.", "The delivery address was wrong.", "The total was not calculated."], answer: 1, explain: "<i>two of the ink cartridges were damaged during delivery</i> → (B)." },
          { no: 180, q: "What does Ms. Morris request for the cartridges?", options: ["A refund", "A discount on her next order", "Replacement items", "A different brand"], answer: 2, explain: "<i>I would appreciate replacements rather than a refund</i> → <b>hàng thay thế</b>. Bẫy: có chữ refund trong bài." }
        ] }
    ]
  }
};
window.ETS_SETS.ets2020_t1 = { id: 'ets2020_t1', name: 'Đề 23: ETS 2020 – Test 1 (Đầy đủ P1–P7)', badge: 'ETS 2020', listening: TESTS.listening, reading: TESTS.reading };
