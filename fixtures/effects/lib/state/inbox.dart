/// A notice the app keeps; [InboxScreen] lists their titles.
class Notice {
  const Notice({required this.id, required this.title});

  final String id;
  final String title;
}

/// App state written by taps on one screen and shown on another.
class Inbox {
  final notices = <Notice>[];

  void add({required String title}) {
    final t = title.trim();
    notices.insert(0, Notice(id: 'n${notices.length}', title: t));
  }
}

final inbox = Inbox();
