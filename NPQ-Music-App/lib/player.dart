import 'dart:async';
import 'dart:math';
import 'package:audio_service/audio_service.dart';
import 'package:flutter/foundation.dart';
import 'package:just_audio/just_audio.dart';
import 'api.dart';

/// Cầu nối giữa hệ điều hành (Control Center / màn hình khoá / tai nghe /
/// Android notification) và [MusicPlayer]. Các lệnh phát, tạm dừng, bài
/// trước/sau, tua từ hệ thống đều được chuyển vào MusicPlayer.
class NpqAudioHandler extends BaseAudioHandler with SeekHandler {
  MusicPlayer? player;

  @override
  Future<void> play() async {
    final p = player;
    if (p != null && !p.audio.playing) await p.toggle();
  }

  @override
  Future<void> pause() async => player?.audio.pause();

  @override
  Future<void> stop() async => player?.audio.pause();

  @override
  Future<void> seek(Duration position) async => player?.audio.seek(position);

  @override
  Future<void> skipToNext() async => player?.next();

  @override
  Future<void> skipToPrevious() async => player?.previous();
}

NpqAudioHandler? audioHandler;

/// Gọi một lần trong main() trước runApp.
Future<void> initAudioService() async {
  if (kIsWeb) return;
  try {
    audioHandler = await AudioService.init(
      builder: NpqAudioHandler.new,
      config: const AudioServiceConfig(
        androidNotificationChannelId: 'online.nguyenphuquyet.music.audio',
        androidNotificationChannelName: 'NPQ Music',
        // Giữ foreground service cả khi tạm dừng. Nhiều ROM Trung Quốc
        // (MIUI/HyperOS, ColorOS, OriginOS, Flyme...) sẽ "đóng băng" tiến
        // trình và biến thẻ media thành thẻ chết không có nút ngay sau khi
        // service bị hạ khỏi foreground lúc pause. Giữ foreground giúp
        // notification + nút điều khiển luôn sống.
        androidStopForegroundOnPause: false,
        // audio_service bắt buộc ongoing = false khi stopForegroundOnPause
        // = false (assert trong constructor của AudioServiceConfig).
        androidNotificationOngoing: false,
        // Khi service dừng hẳn (vd: tắt trình phát trong tab Cá nhân), gỡ
        // luôn notification thay vì để lại thẻ "media resumption" trống
        // không có nút trên các ROM đó.
        androidResumeOnClick: false,
      ),
    );
  } catch (e) {
    // Không có audio_service (nền tảng chưa cấu hình) thì vẫn phát nhạc bình thường.
    debugPrint('AudioService init failed: $e');
  }
}

class MusicPlayer extends ChangeNotifier {
  final Api api;
  final AudioPlayer audio = AudioPlayer();
  final List<StreamSubscription<dynamic>> _subscriptions = [];
  List<Json> queue = [];
  int index = -1;
  bool shuffle = false;
  int repeat = 0;
  String? error;
  int _generation = 0;
  bool _loading = false;
  bool _handlingEnd = false;
  int? _finishedGeneration;
  // Số lần tự nối lại nguồn phát khi lỗi (client_id bị thu hồi, link CDN hết
  // token, mạng chập chờn...). Mỗi lần nối lại, server sẽ resolve link phát
  // mới và tự tạo lại client_id nếu cần.
  static const int _maxSourceRetries = 3;
  int _streamRetryCount = 0;
  bool _recoveringStream = false;
  // Tuỳ chọn trong tab "Cá nhân": có hiện trình phát trên thanh thông báo
  // (và màn hình khoá / Control Center) hay không. Mặc định bật.
  bool notificationsEnabled = true;
  Json? get current => index >= 0 && index < queue.length ? queue[index] : null;

  /// Đang ở bài cuối và không lặp / không xáo -> hết hàng đợi thật sự.
  bool get _atQueueEnd => index == queue.length - 1 && repeat == 0 && !shuffle;

  MusicPlayer(this.api) {
    audioHandler?.player = this;
    _subscriptions.add(
      audio.playerStateStream.listen((state) {
        notifyListeners();
        _publishState();
        if (state.processingState == ProcessingState.completed) {
          unawaited(_finishTrack());
        }
      }),
    );
    _subscriptions.add(
      audio.positionStream.listen((position) {
        notifyListeners();
        // Phát ổn định trở lại sau khi nối lại -> cho phép nối lại tiếp nếu
        // sau này lỗi (giống onPlaying ở web).
        if (_streamRetryCount != 0 &&
            audio.playing &&
            position > const Duration(seconds: 5)) {
          _streamRetryCount = 0;
        }
        final seconds = (current?['duration'] as num?)?.toDouble();
        // MP3 VBR can report a duration longer than the actual track.
        // Use the same backend duration as the progress bar.
        if (audio.playing &&
            audio.processingState == ProcessingState.ready &&
            seconds != null &&
            seconds > 0 &&
            position.inMilliseconds >= (seconds * 1000).round()) {
          unawaited(_finishTrack());
        }
      }),
    );
    _subscriptions.add(
      audio.durationStream.listen((_) {
        notifyListeners();
        _publishItem();
      }),
    );
    // Tua / nhảy vị trí: cập nhật lại thanh tiến trình ở Control Center.
    _subscriptions.add(
      audio.positionDiscontinuityStream.listen((_) => _publishState()),
    );
    _subscriptions.add(
      audio.errorStream.listen((e) {
        // Lỗi giữa chừng (không phải lúc đang nạp bài mới) -> thử tự phục
        // hồi thay vì bỏ cuộc ngay.
        debugPrint('AUDIO ERROR: $e');
        unawaited(_recoverStream(e));
      }),
    );
  }

  // ---- Đồng bộ với Control Center / màn hình khoá ----
  /// `force` dùng khi vừa bật lại tuỳ chọn: lúc đó cần đẩy ngay thông tin
  /// bài đang phát dù cờ vừa đổi.
  void _publishItem({bool force = false}) {
    final h = audioHandler;
    final song = current;
    if (h == null || song == null) return;
    if (!notificationsEnabled && !force) return;
    final cover = api.media(song['coverUrl']);
    final seconds = (song['duration'] as num?)?.toInt();
    h.mediaItem.add(
      MediaItem(
        id: song['id'].toString(),
        title: song['title']?.toString() ?? '',
        artist: song['artist']?.toString() ?? '',
        album: 'NPQ Music',
        artUri: cover.isEmpty ? null : Uri.parse(cover),
        // Ưu tiên thời lượng từ API (audio.duration có thể sai với MP3 VBR).
        duration: (seconds != null && seconds > 0)
            ? Duration(seconds: seconds)
            : audio.duration,
      ),
    );
  }

  void _publishState({bool force = false}) {
    final h = audioHandler;
    if (h == null) return;
    if (!notificationsEnabled && !force) return;
    final playing = audio.playing;
    final hasSong = current != null;
    h.playbackState.add(
      PlaybackState(
        controls: [
          MediaControl.skipToPrevious,
          if (playing) MediaControl.pause else MediaControl.play,
          MediaControl.skipToNext,
        ],
        systemActions: const {
          MediaAction.seek,
          MediaAction.skipToNext,
          MediaAction.skipToPrevious,
        },
        androidCompactActionIndices: const [0, 1, 2],
        processingState: switch (audio.processingState) {
          // idle/completed giữa hai bài sẽ làm OS huỷ phiên phát (mất
          // notification, gỡ foreground service) -> giữ loading/ready.
          ProcessingState.idle =>
            (hasSong && _loading)
                ? AudioProcessingState.loading
                : (hasSong
                      ? AudioProcessingState.ready
                      : AudioProcessingState.idle),
          ProcessingState.loading => AudioProcessingState.loading,
          ProcessingState.buffering => AudioProcessingState.buffering,
          ProcessingState.ready => AudioProcessingState.ready,
          ProcessingState.completed =>
            (hasSong && !_atQueueEnd)
                ? AudioProcessingState.ready
                : AudioProcessingState.completed,
        },
        playing: playing,
        updatePosition: audio.position,
        bufferedPosition: audio.bufferedPosition,
        speed: audio.speed,
        queueIndex: index < 0 ? null : index,
      ),
    );
  }

  /// Bật/tắt trình phát trên thanh thông báo / màn hình khoá.
  ///
  /// Tắt chỉ gỡ notification (đẩy phiên phát về idle để hệ điều hành đóng
  /// foreground service) chứ KHÔNG dừng nhạc đang phát; bật lại thì đẩy
  /// ngay thông tin bài hiện tại lên lại.
  void setNotificationsEnabled(bool value) {
    if (notificationsEnabled == value) return;
    notificationsEnabled = value;
    if (value) {
      _publishItem(force: true);
      _publishState(force: true);
    } else {
      audioHandler?.playbackState.add(
        PlaybackState(
          processingState: AudioProcessingState.idle,
          playing: false,
        ),
      );
    }
    notifyListeners();
  }

  /// Nạp nguồn phát [url], tự thử lại khi lỗi. Từ lần thử thứ 2 trở đi thêm
  /// `retry=<n>` để trình phát không dùng lại link phát cũ đã hết hạn và
  /// buộc server resolve link mới (tạo lại client_id nếu SoundCloud đã thu
  /// hồi id cũ).
  Future<void> _loadSource(String url, int generation) async {
    Object? lastError;
    for (var attempt = 0; attempt < _maxSourceRetries; attempt++) {
      if (generation != _generation) return;
      final target = attempt == 0
          ? url
          : '$url${url.contains('?') ? '&' : '?'}retry=$attempt';
      try {
        await audio.setAudioSource(AudioSource.uri(Uri.parse(target)));
        return;
      } catch (e) {
        lastError = e;
        debugPrint('SET SOURCE ERROR (lần ${attempt + 1}): $e');
        if (attempt < _maxSourceRetries - 1) {
          await Future<void>.delayed(
            Duration(milliseconds: 500 * (attempt + 1)),
          );
        }
      }
    }
    throw lastError ?? Exception('Không tải được nguồn phát');
  }

  /// Tự phục hồi khi nguồn phát lỗi giữa chừng: giữ vị trí đang nghe rồi
  /// nạp lại nguồn mới. Chỉ thử tối đa [_maxSourceRetries] lần cho mỗi bài.
  Future<void> _recoverStream(Object cause) async {
    final song = current;
    if (_recoveringStream ||
        _loading ||
        song == null ||
        _streamRetryCount >= _maxSourceRetries) {
      error = 'Không phát được bài hát này. $cause';
      notifyListeners();
      return;
    }

    final generation = _generation;
    final position = audio.position;
    _recoveringStream = true;
    _streamRetryCount++;
    debugPrint('RECOVER STREAM lần $_streamRetryCount: $cause');
    notifyListeners();
    try {
      // Giữ notification/foreground service: chỉ tạm dừng, không stop().
      await audio.pause();
      if (generation != _generation) return;
      await _loadSource(api.media(song['audioUrl']), generation);
      if (generation != _generation) return;
      if (position > Duration.zero) {
        try {
          await audio.seek(position);
        } catch (e) {
          debugPrint('RECOVER SEEK ERROR: $e');
        }
      }
      error = null;
      unawaited(
        audio.play().catchError((Object e) {
          error = 'Không phát được âm thanh: $e';
          notifyListeners();
        }),
      );
      _publishState();
    } catch (e) {
      debugPrint('RECOVER ERROR: $e');
      if (generation == _generation) {
        error = 'Không phát được bài hát này. $e';
        notifyListeners();
      }
    } finally {
      _recoveringStream = false;
    }
  }

  Future<void> play(List<Json> songs, int selected) async {
    if (songs.isEmpty) return;
    final generation = ++_generation;
    _loading = true;
    _streamRetryCount = 0;
    queue = List.of(songs);
    index = selected;
    error = null;
    notifyListeners();
    final song = current!;
    _publishItem();
    final url = api.media(song['audioUrl']);
    debugPrint('PLAY -> ${song['title']} | $url');
    _publishState(); // báo "loading" cho Control Center ngay
    try {
      // KHÔNG gọi audio.stop(): nó đẩy trạng thái về idle làm hệ điều hành
      // huỷ notification / foreground service. setAudioSource tự thay nguồn cũ.
      if (url.isEmpty) throw Exception('Bài hát không có audioUrl');
      await _loadSource(url, generation);
      if (generation != _generation) return;
      unawaited(
        audio.play().catchError((Object e) {
          error = 'Không phát được âm thanh: $e';
          notifyListeners();
        }),
      );
      _publishState();
      unawaited(
        api
            .request(
              '/api/songs/${song['id']}',
              method: 'PATCH',
              data: {'action': 'increment-play'},
            )
            .catchError((Object _) => null),
      );
    } catch (e) {
      if (generation == _generation) {
        error = 'Không tải được bài hát: $e';
        debugPrint('PLAY ERROR: $e');
        notifyListeners();
      }
    } finally {
      if (generation == _generation) {
        _loading = false;
        _publishState();
      }
    }
  }

  Future<void> _finishTrack() async {
    // Position and completion events may arrive together. Advance only once,
    // and ignore events belonging to the source being replaced.
    if (_loading ||
        _handlingEnd ||
        _finishedGeneration == _generation ||
        current == null) {
      return;
    }
    _handlingEnd = true;
    final generation = _generation;
    _finishedGeneration = generation;
    try {
      await next(automatic: true);
      if (_generation == generation && repeat == 2) {
        _finishedGeneration = null;
      }
    } finally {
      _handlingEnd = false;
    }
  }

  Future<void> toggle() async {
    if (audio.playing) {
      await audio.pause();
    } else {
      if (audio.processingState == ProcessingState.completed ||
          _finishedGeneration == _generation) {
        await audio.seek(Duration.zero);
        _finishedGeneration = null;
      }
      unawaited(
        audio.play().catchError((Object e) {
          error = '$e';
          notifyListeners();
        }),
      );
    }
  }

  Future<void> next({bool automatic = false}) async {
    if (queue.isEmpty) return;
    if (automatic && repeat == 2) {
      await audio.seek(Duration.zero);
      unawaited(
        audio.play().catchError((Object e) {
          error = 'Không phát được âm thanh: $e';
          notifyListeners();
        }),
      );
      return;
    }
    if (automatic && index == queue.length - 1 && repeat == 0 && !shuffle) {
      await audio.pause();
      return;
    }
    var target = (index + 1) % queue.length;
    if (shuffle && queue.length > 1) {
      target = (index + 1 + Random().nextInt(queue.length - 1)) % queue.length;
    }
    await play(queue, target);
  }

  Future<void> previous() async {
    if (audio.position.inSeconds > 3) {
      await audio.seek(Duration.zero);
      return;
    }
    if (queue.isNotEmpty) {
      await play(queue, (index - 1 + queue.length) % queue.length);
    }
  }

  void toggleShuffle() {
    shuffle = !shuffle;
    notifyListeners();
  }

  void cycleRepeat() {
    repeat = (repeat + 1) % 3;
    notifyListeners();
  }

  @override
  void dispose() {
    if (audioHandler?.player == this) audioHandler?.player = null;
    for (final subscription in _subscriptions) {
      subscription.cancel();
    }
    audio.dispose();
    super.dispose();
  }
}
