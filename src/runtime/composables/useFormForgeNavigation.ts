import { inject, onScopeDispose } from 'vue'
import { matchedRouteKey, onBeforeRouteLeave, onBeforeRouteUpdate, routerKey } from 'vue-router'

export function useFormForgeNavigation(guard: () => boolean | Promise<boolean>) {
  if (typeof window === 'undefined') return
  if (inject(matchedRouteKey, null)?.value) {
    onBeforeRouteLeave(guard)
    onBeforeRouteUpdate(guard)
    return
  }
  const router = inject(routerKey, null)
  if (router) onScopeDispose(router.beforeEach(guard))
}
