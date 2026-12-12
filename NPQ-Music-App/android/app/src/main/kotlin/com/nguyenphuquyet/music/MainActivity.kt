package com.nguyenphuquyet.music

import com.ryanheise.audioservice.AudioServiceActivity

// Phải kế thừa AudioServiceActivity (thay vì FlutterActivity) thì audio_service
// mới gắn được media session + notification trình phát lên thanh thông báo;
// nếu không, nhạc vẫn phát nhưng không có notification điều khiển.
class MainActivity : AudioServiceActivity()
