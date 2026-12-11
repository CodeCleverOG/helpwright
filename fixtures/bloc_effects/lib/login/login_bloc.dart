import 'package:flutter_bloc/flutter_bloc.dart';

sealed class LoginEvent {}

final class LoginSubmitted extends LoginEvent {}

final class ResetRequested extends LoginEvent {}

sealed class LoginState {}

final class LoginInitial extends LoginState {}

final class LoginLoading extends LoginState {}

final class LoginSuccess extends LoginState {}

final class LoginFailure extends LoginState {}

final class ResetEmailSent extends LoginState {}

class LoginBloc extends Bloc<LoginEvent, LoginState> {
  LoginBloc(this._checkPassword) : super(LoginInitial()) {
    on<LoginSubmitted>(_onSubmitted);
    on<ResetRequested>((event, emit) => emit(ResetEmailSent()));
  }

  final Future<bool> Function() _checkPassword;

  Future<void> _onSubmitted(
    LoginSubmitted event,
    Emitter<LoginState> emit,
  ) async {
    emit(LoginLoading());
    final ok = await _checkPassword();
    emit(ok ? LoginSuccess() : LoginFailure());
  }
}
