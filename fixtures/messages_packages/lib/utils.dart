import 'package:fluttertoast/fluttertoast.dart';

/// The app's own toast helper: the text comes from each caller.
class Utils {
  static void showErrorToast(String message) {
    Fluttertoast.showToast(msg: message, toastLength: Toast.LENGTH_LONG);
  }
}
