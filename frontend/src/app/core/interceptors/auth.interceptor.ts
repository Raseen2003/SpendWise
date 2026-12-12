import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth';
import { environment } from '../../../environments/environment';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);

  const isApiRequest = req.url.startsWith(environment.apiBaseUrl);
  const isAuthEndpoint =
    req.url.endsWith('/auth/login') || req.url.endsWith('/auth/register');

  let outgoingReq = req;
  if (isApiRequest && !isAuthEndpoint && !req.headers.has('Authorization')) {
    const token = authService.getToken();
    if (token) {
      outgoingReq = req.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`
        }
      });
    }
  }

  return next(outgoingReq).pipe(
    catchError((error) => {
      if (error.status === 401 && isApiRequest && !isAuthEndpoint) {
        authService.logout(true);
      }
      return throwError(() => error);
    })
  );
};
