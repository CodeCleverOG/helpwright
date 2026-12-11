abstract final class Validators {
  static String? required(String? value) =>
      (value == null || value.isEmpty) ? 'This field is required' : null;
}
