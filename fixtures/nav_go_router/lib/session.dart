/// Who is using the app: read by the router's guard.
class Session {
  bool isPremium = false;
  bool signedIn = false;
}

final session = Session();
