import 'package:flutter/material.dart';

/// A row that opens the page it is given.
class PageTile extends StatelessWidget {
  const PageTile({super.key, required this.title, required this.page});

  final String title;
  final Widget page;

  @override
  Widget build(BuildContext context) {
    return ListTile(
      title: Text(title),
      onTap: () =>
          Navigator.of(context).push(MaterialPageRoute(builder: (_) => page)),
    );
  }
}

/// A row that pushes the route it is given.
class RouteTile extends StatelessWidget {
  const RouteTile({super.key, required this.title, required this.route});

  final String title;
  final Route<void> route;

  @override
  Widget build(BuildContext context) {
    return ListTile(
      title: Text(title),
      onTap: () => Navigator.push(context, route),
    );
  }
}
