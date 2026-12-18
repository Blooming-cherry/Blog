<!DOCTYPE html>
<html lang="{{ config.language }}">
<head>
  <script>
  (function(){var q='',s='';try{q=new URLSearchParams(location.search).get('lang')||''}catch(e){}try{s=localStorage.getItem('adaydream-blog-lang')||''}catch(e){}var n=/^zh(?:[-_]|$)/i.test(q)?'zh-CN':/^en(?:[-_]|$)/i.test(q)?'en':/^zh(?:[-_]|$)/i.test(s)?'zh-CN':/^en(?:[-_]|$)/i.test(s)?'en':/^zh(?:[-_]|$)/i.test(navigator.language||'')?'zh-CN':'en';if(/^(zh|en)(?:[-_]|$)/i.test(q)){try{localStorage.setItem('adaydream-blog-lang',n)}catch(e){}}document.documentElement.lang=n;document.documentElement.dataset.siteLang=n==='en'?'en':'zh';if(n==='en'){document.documentElement.classList.add('blog-en-pending');setTimeout(function(){if(document.documentElement.classList.contains('blog-en-pending')){document.documentElement.classList.remove('blog-en-pending');document.documentElement.lang='zh-CN';document.documentElement.dataset.siteLang='zh'}},5000)}})();
  </script>
  <style>html.blog-en-pending body{visibility:hidden}</style>
  {{ partial('_partials/head/head.swig', {}, {cache: theme.cache.enable}) }}
  {% include '_partials/head/head-unique.swig' %}
  {{- next_inject('head') }}
  <title>{% block title %}{% endblock %}</title>
  {{ partial('_third-party/analytics/index.swig', {}, {cache: theme.cache.enable}) }}
  {{ partial('_scripts/noscript.swig', {}, {cache: theme.cache.enable}) }}
</head>

<body itemscope itemtype="http://schema.org/WebPage">
  <div class="container{%- if theme.motion.enable %} use-motion{%- endif %}">
    <div class="headband"></div>

    <header class="header" itemscope itemtype="http://schema.org/WPHeader">
      <div class="header-inner">{% include '_partials/header/index.swig' %}</div>
    </header>

    {{ partial('_partials/widgets.swig', {}, {cache: theme.cache.enable}) }}

    <main class="main">
      <div class="main-inner">
        <div class="content-wrap">
          {% include '_partials/header/sub-menu.swig' %}
          <div id="en-notice" hidden translate="no" data-i18n-skip role="note">Machine-translated from Chinese. Code, formulas and quoted terms are left as written. <a id="en-original" href="?lang=zh">Original</a></div>
          <div class="content {% block class %}{% endblock %}">
            {% block content %}{% endblock %}
          </div>
          {% include '_partials/comments.swig' %}
        </div>
        {%- if theme.sidebar.display !== 'remove' %}
          {% block sidebar %}{% endblock %}
        {%- endif %}
      </div>
    </main>

    <footer class="footer">
      <div class="footer-inner">
        {% include '_partials/languages.swig' %}
        {{ partial('_partials/footer.swig', {}, {cache: theme.cache.enable}) }}
        {{ partial('_third-party/statistics/index.swig', {}, {cache: theme.cache.enable}) }}
      </div>
    </footer>
  </div>

  {{ partial('_scripts/index.swig', {}, {cache: theme.cache.enable}) }}
  {{ partial('_third-party/index.swig', {}, {cache: theme.cache.enable}) }}

  {%- if theme.pjax %}
    <div id="pjax">
  {%- endif %}
  {% include '_third-party/math/index.swig' %}
  {% include '_third-party/quicklink.swig' %}

  {{- next_inject('bodyEnd') }}
  {%- if theme.pjax %}
    </div>
  {%- endif %}
</body>
</html>
