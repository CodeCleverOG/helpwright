import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../home/home_screen.dart';
import 'login_bloc.dart';

class LoginScreen extends StatelessWidget {
  const LoginScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocListener<LoginBloc, LoginState>(
      listener: (context, state) {
        if (state is LoginSuccess) {
          Navigator.pushReplacement(
            context,
            MaterialPageRoute<void>(builder: (context) => const HomeScreen()),
          );
        } else if (state is LoginFailure) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Wrong email or password')),
          );
        } else if (state is ResetEmailSent) {
          ScaffoldMessenger.of(
            context,
          ).showSnackBar(const SnackBar(content: Text('Check your inbox')));
        }
      },
      child: Scaffold(
        appBar: AppBar(title: const Text('Sign in')),
        body: BlocBuilder<LoginBloc, LoginState>(
          builder: (context, state) => Column(
            children: [
              if (state is LoginLoading) const LinearProgressIndicator(),
              ElevatedButton(
                onPressed: () =>
                    context.read<LoginBloc>().add(LoginSubmitted()),
                child: const Text('Sign in'),
              ),
              TextButton(
                onPressed: () =>
                    context.read<LoginBloc>().add(ResetRequested()),
                child: const Text('Forgot password?'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Provides the bloc around the view: the page and the view are one screen.
class LoginPage extends StatelessWidget {
  const LoginPage({super.key});

  @override
  Widget build(BuildContext context) {
    return BlocProvider(
      create: (context) => LoginBloc(() async => true),
      child: const LoginScreen(),
    );
  }
}
